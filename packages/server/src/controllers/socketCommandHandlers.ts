/**
 * Slash commands that need the server: /clear (any joined user, announced,
 * once per room per CLEAR_ROOM_COOLDOWN_MS) and /debug (the prompt behind
 * the room's latest AI reply, sent only to whoever asked).
 */

import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { getRoomAudience } from "./roomAudience.js";
import { withJoinedUser } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

const MS_PER_SECOND = 1000;

export const handleClearRoom = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "clearing the room", userMessage: "Failed to clear the chat" },
    async ({ roomId, username }) => {
      const cooldown = await context.clearRoomLimiter.check(roomId);
      if (!cooldown.allowed) {
        const seconds = Math.ceil((cooldown.retryAfterMs ?? 0) / MS_PER_SECOND);
        socket.emit(SOCKET_EVENTS.ERROR, {
          message: `The chat was cleared moments ago. Try again in ${seconds}s.`,
        });
        return;
      }

      // Stored history first: if Redis refuses, nothing has been cleared
      // yet and the user is told, instead of the old transcript coming back
      // on the next page load
      await context.messageHistory.clearRoom(roomId);
      context.chatOrchestrator.clearRoom(roomId);

      // Guests reading the main room through its preview see it empty too
      context.io
        .to(getRoomAudience(roomId, context.previewRoomId))
        .emit(SOCKET_EVENTS.ROOM_CLEARED, {
          roomId,
          by: username,
          timestamp: Date.now(),
        });
      console.info(`🧹 ${username} cleared ${roomId}`);
    },
  );

export const handleGetLastPrompt = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    {
      action: "getting the last prompt",
      userMessage: "Failed to get the last prompt",
    },
    ({ roomId }) => {
      socket.emit(SOCKET_EVENTS.LAST_PROMPT, {
        roomId,
        prompt: context.chatOrchestrator.getLatestPrompt(roomId),
      });
    },
  );
