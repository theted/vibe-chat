/**
 * `join-room`: validate the request, move the socket from the room it was in
 * to the one it asked for, scope the room's AIs, and send the room's state
 * and history.
 */

import type { Socket } from "socket.io";
import { JOIN_REFUSED_FOR_NOW, SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { ConnectedUser } from "@/types.js";
import { MAX_ROOM_SEATS_PER_ADDRESS } from "@/config/serverConfig.js";
import { getClientIp } from "@/utils/httpUtils.js";
import { toRateLimitKey } from "@/utils/rateLimitKey.js";
import { warnSocketError } from "@/utils/socketErrors.js";
import { buildRoomSnapshot } from "./roomSnapshot.js";
import {
  applyRoomAIScope,
  canCarryHistory,
  type RoomAIScope,
} from "./roomScope.js";
import { runGuarded } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { parseJoinRoomPayload, type JoinRequest } from "./socketValidation.js";

/**
 * Tell a room one of its users is gone, and clear their typing indicator:
 * nothing else would, once the socket no longer hears the room.
 */
export const announceDeparture = (
  context: SocketHandlerContext,
  socket: Socket,
  { username, roomId }: ConnectedUser,
): void => {
  // Sent even if another tab stays: this one may have been the one typing
  context.io
    .to(roomId)
    .emit(SOCKET_EVENTS.USER_TYPING_STOP, { username, roomId });

  // Still there in another tab: nobody has left
  const isStillPresent = context.roomManager
    .getRoomParticipants(roomId)
    .some((p) => p.socketId !== socket.id && p.username === username);
  if (isStillPresent) return;

  socket.to(roomId).emit(SOCKET_EVENTS.USER_LEFT, {
    username,
    timestamp: Date.now(),
  });
};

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
  socket.leave(context.previewRoomId);
  socket.join(roomId);
};

/**
 * What to tell the user when the private chat they asked for is not quite
 * what they got, or null when every model they named is there.
 */
export const describeScopeProblem = ({
  requestedPrivate,
  privateAiIds,
  unavailableAiIds,
}: RoomAIScope): string | null => {
  const isSingle = unavailableAiIds.length === 1;
  if (requestedPrivate && privateAiIds.length === 0) {
    const subject = isSingle ? "That model is" : "None of those models are";
    return `${subject} available right now, so this room behaves like the main room.`;
  }
  if (unavailableAiIds.length === 0) return null;
  return `${unavailableAiIds.join(", ")} ${isSingle ? "isn't" : "aren't"} available right now, so ${
    isSingle ? "it's" : "they're"
  } not in this chat.`;
};

/**
 * Seed a new private room with the one the user came from, unless it already
 * has a conversation. The client reads Redis (or the orchestrator's context
 * without Redis) and the models read the orchestrator's context, so both get
 * the copy - and both are judged empty by what the client would be shown.
 */
const carryRoomHistory = async (
  context: SocketHandlerContext,
  fromRoomId: string,
  toRoomId: string,
): Promise<void> => {
  const { chatOrchestrator, messageHistory } = context;
  const existing = await messageHistory.getRecentMessages(
    toRoomId,
    chatOrchestrator.contextManager,
  );
  if (existing.length > 0) return;

  await messageHistory.copyRoomHistory(fromRoomId, toRoomId);
  chatOrchestrator.copyRoomContext(fromRoomId, toRoomId);
};

const sendJoinHistory = (
  context: SocketHandlerContext,
  socket: Socket,
  { username, roomId, carryHistoryFrom }: JoinRequest,
): void => {
  const historyReady = canCarryHistory(carryHistoryFrom, roomId, username)
    ? carryRoomHistory(context, carryHistoryFrom, roomId)
    : Promise.resolve();

  historyReady
    .then(() => context.sendRecentMessages(socket, roomId))
    .catch((error) => {
      warnSocketError("Failed to send room history after join", error);
    });
};

/** Other sockets' own id rooms: joining one would intercept direct replies. */
const isSocketIdRoom = (context: SocketHandlerContext, roomId: string) =>
  context.io.sockets.sockets.has(roomId);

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
      const other =
        socketId !== socket.id && context.io.sockets.sockets.get?.(socketId);
      return other && toRateLimitKey(getClientIp(other)) === address;
    });
  return others.length >= MAX_ROOM_SEATS_PER_ADDRESS;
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
      const parsed = parseJoinRoomPayload(data, (roomId) =>
        isSocketIdRoom(context, roomId),
      );
      if (!parsed.valid) {
        socket.emit(SOCKET_EVENTS.ERROR, { message: parsed.message });
        return;
      }

      const { username, roomId } = parsed.request;
      const previous = context.connectedUsers.get(socket.id);
      // A repeated join (a double click, a reconnect) is not a new arrival
      const isAlreadyThere =
        previous?.roomId === roomId && previous.username === username;
      const userData = { username, joinedAt: Date.now() };

      if (hasTooManySeats(context, socket, roomId)) {
        socket.emit(SOCKET_EVENTS.ERROR, {
          message: "Too many people from this network are in the room.",
          code: JOIN_REFUSED_FOR_NOW,
        });
        return;
      }

      const room = context.roomManager.joinRoom(socket.id, roomId, userData);
      if (!room) {
        socket.emit(SOCKET_EVENTS.ERROR, {
          message: "Failed to join room - room may be full",
        });
        return;
      }

      switchSocketRooms(context, socket, previous, roomId);
      const roomScope = applyRoomAIScope(context.chatOrchestrator, roomId);

      context.connectedUsers.set(socket.id, { ...userData, roomId });
      context.metricsService.updateActiveUsers(context.connectedUsers.size);
      context.metricsService.updateActiveRooms(
        context.roomManager.getStats().totalRooms,
      );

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

      sendJoinHistory(context, socket, parsed.request);

      if (!isAlreadyThere) {
        socket.to(roomId).emit(SOCKET_EVENTS.USER_JOINED, {
          username,
          timestamp: Date.now(),
        });
        console.info(`${username} joined room ${roomId}`);
      }
    },
  );
