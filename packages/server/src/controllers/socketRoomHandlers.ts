import type { Socket } from "socket.io";

import { runGuarded } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { announceDeparture } from "./socketJoinHandler.js";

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

    context.roomManager.cleanup(socket.id);
    context.connectedUsers.delete(socket.id);
    context.metricsService.updateActiveUsers(context.connectedUsers.size);
    context.metricsService.updateActiveRooms(
      context.roomManager.getStats().totalRooms,
    );
  });
