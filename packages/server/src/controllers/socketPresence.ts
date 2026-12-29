/**
 * Who is where: telling a room one of its users is gone, keeping the
 * dashboard's counts current, and `disconnect`.
 */

import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { ConnectedUser } from "@/types.js";
import { runGuarded } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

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

/** Report how many users and rooms there are, after a join or a departure. */
export const updatePresenceMetrics = ({
  connectedUsers,
  metricsService,
  roomManager,
}: SocketHandlerContext): void => {
  metricsService.updateActiveUsers(connectedUsers.size);
  metricsService.updateActiveRooms(roomManager.getStats().totalRooms);
};

export const handleDisconnect = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  runGuarded(socket, { action: "handling disconnect" }, () => {
    const user = context.connectedUsers.get(socket.id);
    if (user) {
      announceDeparture(context, socket, user);
      console.info(`${user.username} disconnected from room ${user.roomId}`);
    }

    context.roomManager.leaveCurrentRoom(socket.id);
    context.connectedUsers.delete(socket.id);
    updatePresenceMetrics(context);
  });
