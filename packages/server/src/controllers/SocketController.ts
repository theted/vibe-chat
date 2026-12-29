import type { Server, Socket } from "socket.io";
import type { ChatOrchestrator } from "@ai-chat/core";
import {
  DEFAULT_ROOM_ID,
  SOCKET_EVENTS,
  isPrivateRoomId,
} from "@ai-chat/ai-configs";

import {
  CLEAR_ROOM_COOLDOWN_MS,
  PREVIEW_ROOM_ID,
  USER_MESSAGE_LIMITS,
} from "@/config/serverConfig.js";
import { RoomManager } from "@/managers/RoomManager.js";
import type { ChatAssistantService } from "@/services/ChatAssistantService.js";
import { MessageHistoryService } from "@/services/MessageHistoryService.js";
import type { MetricsService } from "@/services/MetricsService.js";
import { RateLimiter } from "@/services/RateLimiter.js";
import { createRecentMessageIds } from "@/services/recentMessageIds.js";
import type { RedisClient } from "@/services/RedisClient.js";
import { transformAIServicesToParticipants } from "@/utils/aiServiceUtils.js";
import { ChatAssistantHandler } from "./ChatAssistantHandler.js";
import { setupOrchestratorEventBridge } from "./OrchestratorEventBridge.js";
import { registerSocketConnectionEvents } from "./socketConnectionEvents.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import {
  getRecentMessages,
  sendRecentMessages,
} from "./socketRecentMessages.js";

/**
 * Owns the socket layer's state (the handler context) and is what the rest
 * of the server talks to. What each event does lives in the handlers that
 * registerSocketConnectionEvents and setupOrchestratorEventBridge wire up.
 */
export class SocketController {
  readonly roomManager = new RoomManager();
  private context: SocketHandlerContext;

  constructor(
    io: Server,
    chatOrchestrator: ChatOrchestrator,
    metricsService: MetricsService,
    redisClient: RedisClient | null = null,
    {
      chatAssistantService,
    }: { chatAssistantService?: ChatAssistantService | null } = {},
  ) {
    const messageHistory = new MessageHistoryService({ redisClient });
    this.context = {
      io,
      chatOrchestrator,
      metricsService,
      messageHistory,
      roomManager: this.roomManager,
      connectedUsers: new Map(),
      chatAssistant: chatAssistantService
        ? new ChatAssistantHandler({
            chatAssistantService,
            chatOrchestrator,
            io,
            getRecentMessages: (roomId) =>
              getRecentMessages({ messageHistory, chatOrchestrator }, roomId),
          })
        : null,
      rateLimiter: new RateLimiter({
        redisClient,
        limits: USER_MESSAGE_LIMITS,
        keyPrefix: "rate-limiter:ip:",
      }),
      clearRoomLimiter: new RateLimiter({
        redisClient,
        windowMs: CLEAR_ROOM_COOLDOWN_MS,
        maxMessages: 1,
        keyPrefix: "rate-limiter:clear-room:",
      }),
      recentMessageIds: createRecentMessageIds(),
    };
    setupOrchestratorEventBridge(this.context);
  }

  /** A new socket previews the main room until it joins one. */
  handleConnection(socket: Socket): void {
    console.info(`User connected: ${socket.id}`);
    registerSocketConnectionEvents(this.context, socket);
    socket.join(PREVIEW_ROOM_ID);

    socket.emit(SOCKET_EVENTS.CONNECTION_ESTABLISHED, {
      socketId: socket.id,
      serverTime: Date.now(),
    });
    void sendRecentMessages(this.context, socket, DEFAULT_ROOM_ID);
  }

  broadcastAIParticipants(): void {
    const { io, chatOrchestrator } = this.context;
    io.emit(
      SOCKET_EVENTS.AI_PARTICIPANTS,
      transformAIServicesToParticipants(chatOrchestrator.aiServices),
    );
  }

  /**
   * Public: served unauthenticated at /api/stats, so private rooms (whose
   * ids name their owners) are left out of the per-room list.
   */
  getStats() {
    const orchestrator = this.context.chatOrchestrator.getStatus();
    return {
      connectedUsers: this.context.connectedUsers.size,
      rooms: this.roomManager.getStats(),
      orchestrator: {
        ...orchestrator,
        rooms: orchestrator.rooms.filter(
          ({ roomId }) => !isPrivateRoomId(roomId),
        ),
      },
    };
  }
}
