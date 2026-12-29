/**
 * `join-room`: validate the request, move the socket from the room it was in
 * to the one it asked for, scope the room's AIs, and send the room's state
 * and history.
 */

import type { Socket } from "socket.io";
import { JOIN_REFUSED_FOR_NOW, SOCKET_EVENTS } from "@ai-chat/ai-configs";

import {
  MAX_ROOM_SEATS_PER_ADDRESS,
  PREVIEW_ROOM_ID,
} from "@/config/serverConfig.js";
import type { ConnectedUser } from "@/types.js";
import { getClientIp } from "@/utils/httpUtils.js";
import { toRateLimitKey } from "@/utils/rateLimitKey.js";
import { warnSocketError } from "@/utils/socketErrors.js";
import { buildRoomSnapshot } from "./roomSnapshot.js";
import {
  applyRoomAIScope,
  canCarryHistory,
  describeScopeProblem,
} from "./roomScope.js";
import { runGuarded } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { announceDeparture, updatePresenceMetrics } from "./socketPresence.js";
import {
  carryRoomHistory,
  sendRecentMessages,
} from "./socketRecentMessages.js";
import { parseJoinRoomPayload, type JoinRequest } from "./socketValidation.js";

/**
 * Socket.IO room membership is separate bookkeeping from RoomManager's: a
 * socket left subscribed to its previous room keeps receiving that room's
 * messages and typing events. Only chat rooms are swapped here: "dashboard"
 * is an independent subscription, and the socket's own id room is how
 * Socket.IO addresses it directly.
 */
const switchSocketRooms = (
  context: SocketHandlerContext,
  socket: Socket,
  previous: ConnectedUser | undefined,
  roomId: string,
): void => {
  if (previous && previous.roomId !== roomId) {
    announceDeparture(context, socket, previous);
    socket.leave(previous.roomId);
  }
  socket.leave(PREVIEW_ROOM_ID);
  socket.join(roomId);
};

/** Last step of a join, not waited for: the join itself is already done. */
const sendJoinHistory = async (
  context: SocketHandlerContext,
  socket: Socket,
  { username, roomId, carryHistoryFrom }: JoinRequest,
): Promise<void> => {
  try {
    if (canCarryHistory(carryHistoryFrom, roomId, username)) {
      await carryRoomHistory(context, carryHistoryFrom, roomId);
    }
    await sendRecentMessages(context, socket, roomId);
  } catch (error) {
    warnSocketError("Failed to send room history after join", error);
  }
};

/** Whether this address already holds its share of the room's seats. */
const hasTooManySeats = (
  context: SocketHandlerContext,
  socket: Socket,
  roomId: string,
): boolean => {
  const address = toRateLimitKey(getClientIp(socket));
  if (!address) return false;
  const others = context.roomManager
    .getRoomParticipants(roomId)
    .filter(({ socketId }) => {
      if (socketId === socket.id) return false;
      const other = context.io.sockets.sockets.get(socketId);
      return other && toRateLimitKey(getClientIp(other)) === address;
    });
  return others.length >= MAX_ROOM_SEATS_PER_ADDRESS;
};

const joinRoom = (
  context: SocketHandlerContext,
  socket: Socket,
  request: JoinRequest,
): void => {
  const { username, roomId } = request;
  const { chatOrchestrator, connectedUsers, roomManager } = context;

  if (hasTooManySeats(context, socket, roomId)) {
    socket.emit(SOCKET_EVENTS.ERROR, {
      message: "Too many people from this network are in the room.",
      code: JOIN_REFUSED_FOR_NOW,
    });
    return;
  }
  const userData = { username, joinedAt: Date.now() };
  const room = roomManager.joinRoom(socket.id, roomId, userData);
  if (!room) {
    socket.emit(SOCKET_EVENTS.ERROR, {
      message: "Failed to join room - room may be full",
    });
    return;
  }

  const previous = connectedUsers.get(socket.id);
  switchSocketRooms(context, socket, previous, roomId);
  const roomScope = applyRoomAIScope(chatOrchestrator, roomId);
  connectedUsers.set(socket.id, { ...userData, roomId });
  updatePresenceMetrics(context);

  socket.emit(SOCKET_EVENTS.ROOM_JOINED, {
    ...buildRoomSnapshot(context, roomId),
    roomName: room.name,
    topic: room.topic,
    // Server truth: the client shows its private-chat UI off this, not
    // off the room id, so it never promises models that were not set up.
    privateAiIds: roomScope.privateAiIds,
  });
  const scopeProblem = describeScopeProblem(roomScope);
  if (scopeProblem) {
    socket.emit(SOCKET_EVENTS.ERROR, { message: scopeProblem });
  }
  void sendJoinHistory(context, socket, request);

  // A repeated join (a double click, a reconnect) is not a new arrival
  if (previous?.roomId === roomId && previous.username === username) return;
  socket.to(roomId).emit(SOCKET_EVENTS.USER_JOINED, {
    username,
    timestamp: Date.now(),
  });
  console.info(`${username} joined room ${roomId}`);
};

export const handleJoinRoom = (
  context: SocketHandlerContext,
  socket: Socket,
  data: unknown,
): Promise<void> =>
  runGuarded(
    socket,
    { action: "handling join room", userMessage: "Failed to join room" },
    () => {
      // Other sockets' own id rooms: joining one would intercept the replies
      // sent straight to that socket
      const parsed = parseJoinRoomPayload(data, (roomId) =>
        context.io.sockets.sockets.has(roomId),
      );
      if (!parsed.valid) {
        socket.emit(SOCKET_EVENTS.ERROR, { message: parsed.message });
        return;
      }
      joinRoom(context, socket, parsed.value);
    },
  );
