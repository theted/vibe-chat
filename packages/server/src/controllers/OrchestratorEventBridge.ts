/**
 * OrchestratorEventBridge - Wires ChatOrchestrator events to Socket.IO, metrics
 * and @Chat
 */

import type { RoomAIStatus, UnansweredMessage } from "@ai-chat/core";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { ChatMessage } from "@/types.js";
import { describeError } from "@/utils/socketErrors.js";
import { getRoomAudience } from "./roomAudience.js";
import { toAIStatusPayload } from "./roomScope.js";
import { handleBroadcastMessage } from "./socketBroadcastHandler.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

type AIResponseEvent = {
  providerKey?: string;
  modelKey?: string;
  responseTimeMs?: number;
};

/** Orchestrator event -> the socket event only the AI's own room is sent. */
const GENERATING_EVENTS = {
  "ai-generating-start": SOCKET_EVENTS.AI_GENERATING_START,
  "ai-generating-stop": SOCKET_EVENTS.AI_GENERATING_STOP,
};

/**
 * Bridges orchestrator domain events to Socket.IO emissions, metrics
 * recording and @Chat's hand-off of unanswered messages.
 */
export const setupOrchestratorEventBridge = (
  context: SocketHandlerContext,
): void => {
  const { chatAssistant, chatOrchestrator, io, metricsService } = context;

  chatOrchestrator.on(
    "message-broadcast",
    async ({ message, roomId }: { message: ChatMessage; roomId: string }) => {
      try {
        await handleBroadcastMessage(context, message, roomId);
      } catch (error) {
        console.error(
          `[OrchestratorEventBridge] Failed to broadcast message in room ${roomId}:`,
          describeError(error),
        );
      }
    },
  );

  chatOrchestrator.on("message-unanswered", (event: UnansweredMessage) => {
    void chatAssistant?.handOffUnanswered(event);
  });

  // The AI message budget is per room, so only that room hears about it -
  // plus the guests reading the main room through its preview
  chatOrchestrator.on("ai-status-changed", (status: RoomAIStatus) => {
    io.to(getRoomAudience(status.roomId)).emit(
      SOCKET_EVENTS.AI_STATUS_CHANGED,
      toAIStatusPayload(status),
    );
  });

  for (const [event, socketEvent] of Object.entries(GENERATING_EVENTS)) {
    chatOrchestrator.on(event, (payload?: { roomId?: string }) => {
      if (payload?.roomId) io.to(payload.roomId).emit(socketEvent, payload);
    });
  }

  chatOrchestrator.on("ai-response", (payload: AIResponseEvent) => {
    metricsService.recordAIResponse(payload);
  });

  chatOrchestrator.on(
    "ai-error",
    ({
      error,
      providerKey,
      modelKey,
      responseTimeMs,
    }: AIResponseEvent & { error?: Error }) => {
      metricsService.recordAIError({
        providerKey,
        modelKey,
        responseTimeMs,
        errorMessage: error instanceof Error ? error.message : undefined,
      });
    },
  );

  chatOrchestrator.on("error", ({ error }: { error: Error }) => {
    console.error("Chat orchestrator error:", error);
  });
};
