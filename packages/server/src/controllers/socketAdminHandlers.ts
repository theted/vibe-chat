import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { runGuarded, withJoinedUser } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

export const handleGetAIStatus = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  runGuarded(
    socket,
    { action: "getting AI status", userMessage: "Failed to get AI status" },
    () => {
      socket.emit(SOCKET_EVENTS.AI_STATUS, {
        orchestrator: context.chatOrchestrator.getStatus(),
      });
    },
  );

export const handleAdminWakeAIs = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "waking AIs", isSilentWhenNotJoined: true },
    ({ roomId, username }) => {
      context.chatOrchestrator.wakeUpAIs(roomId);
      socket.to(roomId).emit(SOCKET_EVENTS.ADMIN_ACTION, {
        action: "wake-ais",
        by: username,
      });
    },
  );

export const handleAdminSleepAIs = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "sleeping AIs", isSilentWhenNotJoined: true },
    ({ roomId, username }) => {
      context.chatOrchestrator.putAIsToSleep(
        roomId,
        `admin-sleep-by-${username}`,
      );
      socket.to(roomId).emit(SOCKET_EVENTS.ADMIN_ACTION, {
        action: "sleep-ais",
        by: username,
      });
    },
  );
