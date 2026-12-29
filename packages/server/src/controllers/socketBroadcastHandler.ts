import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import type { ChatMessage } from "@/types.js";
import { warnSocketError } from "@/utils/socketErrors.js";
import { hasPreviewAudience } from "./roomAudience.js";
import { buildRoomSnapshot } from "./roomSnapshot.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

/** Store a posted message, deliver it, and pass an AI's question to @Chat. */
export const handleBroadcastMessage = async (
  context: SocketHandlerContext,
  message: ChatMessage,
  roomId: string,
): Promise<void> => {
  const { chatAssistant, io, messageHistory, metricsService } = context;
  try {
    await messageHistory.storeMessage(roomId, message);
  } catch (error) {
    warnSocketError("Failed to persist message history", error);
  }

  io.to(roomId).emit(SOCKET_EVENTS.NEW_MESSAGE, message);
  // Guests only ever preview the main room; a private chat stays private
  if (hasPreviewAudience(roomId)) {
    const { participants, aiParticipants } = buildRoomSnapshot(context, roomId);
    io.to(PREVIEW_ROOM_ID).emit(SOCKET_EVENTS.PREVIEW_MESSAGE, {
      roomId,
      message,
      participants,
      aiParticipants,
    });
  }

  if (message.senderType !== "ai") return;
  metricsService.recordAIMessage(
    roomId,
    message.aiId || message.sender,
    message,
  );

  // @Chat's own messages: one that says "@Chat" is not a question to itself
  if (message.isInternalResponder) return;
  await chatAssistant?.trigger({
    roomId,
    content: message.content,
    origin: { type: "ai", sender: message.sender, aiId: message.aiId },
  });
};
