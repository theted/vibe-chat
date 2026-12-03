import type { Server, Socket } from "socket.io";
import type { ChatOrchestrator, UnansweredMessage } from "@ai-chat/core";

import { RoomManager } from "@/managers/RoomManager.js";
import { RateLimiter } from "@/services/RateLimiter.js";
import { MessageHistoryService } from "@/services/MessageHistoryService.js";
import type { ChatAssistantService } from "@/services/ChatAssistantService.js";
import type { MetricsService } from "@/services/MetricsService.js";
import type { RedisClient } from "@/services/RedisClient.js";
import { ChatAssistantHandler } from "./ChatAssistantHandler.js";
import { setupOrchestratorEventBridge } from "./OrchestratorEventBridge.js";
import { handleBroadcastMessage } from "./socketBroadcastHandler.js";
import { handleConnection } from "./socketConnectionLifecycle.js";
import { registerSocketConnectionEvents } from "./socketConnectionEvents.js";
import {
  getRecentMessages as getRecentMessagesForRoom,
  sendRecentMessages as sendRecentMessagesToSocket,
} from "./socketRecentMessages.js";
import {
  handleAdminSleepAIs,
  handleAdminWakeAIs,
  handleClearRoom,
  handleDisconnect,
  handleGetAIStatus,
  handleGetLastPrompt,
  handleGetRoomInfo,
  handleJoinRoom,
  handleTopicChange,
  handleUserMessage,
  handleUserTyping,
  type SocketHandlerContext,
} from "./socketEventHandlers.js";
import { transformAIServicesToParticipants } from "@/utils/aiServiceUtils.js";
import {
  CLEAR_ROOM_COOLDOWN_MS,
  PREVIEW_ROOM_ID,
  USER_MESSAGE_LIMITS,
} from "@/config/serverConfig.js";
import {
  DEFAULT_ROOM_ID,
  SOCKET_EVENTS,
  isPrivateRoomId,
} from "@ai-chat/ai-configs";
import type {
  ActiveAIParticipant,
  ChatMessage,
  ConnectedUser,
} from "@/types.js";

export class SocketController {
  private io: Server;
  private chatOrchestrator: ChatOrchestrator;
  private metricsService: MetricsService;
  private messageHistory: MessageHistoryService;
  private previewRoomId: string;
  roomManager: RoomManager;
  private connectedUsers: Map<string, ConnectedUser>;
  private chatAssistant: ChatAssistantHandler;
  private rateLimiter: RateLimiter;
  private clearRoomLimiter: RateLimiter;

  constructor(
    io: Server,
    chatOrchestrator: ChatOrchestrator,
    metricsService: MetricsService,
    redisClient: RedisClient | null = null,
    options: { chatAssistantService?: ChatAssistantService | null } = {},
  ) {
    this.io = io;
    this.chatOrchestrator = chatOrchestrator;
    this.metricsService = metricsService;
    this.messageHistory = new MessageHistoryService({ redisClient });
    this.previewRoomId = PREVIEW_ROOM_ID;
    this.roomManager = new RoomManager();
    this.connectedUsers = new Map();
    this.rateLimiter = new RateLimiter({
      redisClient,
      limits: USER_MESSAGE_LIMITS,
      keyPrefix: "rate-limiter:ip:",
    });
    this.clearRoomLimiter = new RateLimiter({
      redisClient,
      windowMs: CLEAR_ROOM_COOLDOWN_MS,
      maxMessages: 1,
      keyPrefix: "rate-limiter:clear-room:",
    });

    this.chatAssistant = new ChatAssistantHandler({
      chatAssistantService: options.chatAssistantService || null,
      chatOrchestrator,
      io,
      getRecentMessages: (roomId) => this.getRecentMessages(roomId),
    });

    chatOrchestrator.on("message-unanswered", (event: UnansweredMessage) => {
      void this.chatAssistant.handOffUnanswered(event);
    });

    setupOrchestratorEventBridge({
      chatOrchestrator,
      io,
      metricsService,
      previewRoomId: this.previewRoomId,
      onBroadcast: (message, roomId) =>
        this.handleBroadcastMessage(message, roomId),
    });
  }

  handleBroadcastMessage(message: ChatMessage, roomId: string): Promise<void> {
    return handleBroadcastMessage(this.getHandlerContext(), message, roomId);
  }

  handleConnection(socket: Socket): void {
    handleConnection(socket, {
      previewRoomId: this.previewRoomId,
      setupSocketEvents: (clientSocket) => this.setupSocketEvents(clientSocket),
      sendRecentMessages: (clientSocket) =>
        this.sendRecentMessages(clientSocket),
    });
  }

  setupSocketEvents(socket: Socket): void {
    // Built per event, so each handler sees the current state
    const context = () => this.getHandlerContext();
    registerSocketConnectionEvents({
      socket,
      metricsService: this.metricsService,
      getActiveAIParticipants: () => this.getActiveAIParticipants(),
      handlers: {
        joinRoom: (data) => handleJoinRoom(context(), socket, data),
        userMessage: (data) => handleUserMessage(context(), socket, data),
        changeTopic: (data) => handleTopicChange(context(), socket, data),
        userTyping: (isTyping) => handleUserTyping(context(), socket, isTyping),
        getRoomInfo: () => handleGetRoomInfo(context(), socket),
        getAIStatus: () => handleGetAIStatus(context(), socket),
        adminWakeAIs: () => handleAdminWakeAIs(context(), socket),
        adminSleepAIs: () => handleAdminSleepAIs(context(), socket),
        clearRoom: () => handleClearRoom(context(), socket),
        getLastPrompt: () => handleGetLastPrompt(context(), socket),
        disconnect: () => handleDisconnect(context(), socket),
      },
    });
  }

  getActiveAIParticipants(): ActiveAIParticipant[] {
    return transformAIServicesToParticipants(this.chatOrchestrator.aiServices);
  }

  broadcastAIParticipants(): void {
    this.io.emit(SOCKET_EVENTS.AI_PARTICIPANTS, this.getActiveAIParticipants());
  }

  getRecentMessages(roomId = DEFAULT_ROOM_ID): Promise<ChatMessage[]> {
    return getRecentMessagesForRoom(
      this.messageHistory,
      this.chatOrchestrator,
      roomId,
    );
  }

  /**
   * Send a room's history to a socket, unless the socket has moved on while
   * it was being read. A socket that has not joined is previewing the main
   * room.
   */
  async sendRecentMessages(
    socket: Socket,
    roomId = DEFAULT_ROOM_ID,
  ): Promise<void> {
    await sendRecentMessagesToSocket(socket, roomId, {
      messageHistory: this.messageHistory,
      chatOrchestrator: this.chatOrchestrator,
      roomManager: this.roomManager,
      getActiveAIParticipants: () => this.getActiveAIParticipants(),
      isStillWanted: () =>
        (this.connectedUsers.get(socket.id)?.roomId ?? DEFAULT_ROOM_ID) ===
        roomId,
    });
  }

  /**
   * Public: served unauthenticated at /api/stats, so private rooms (whose
   * ids name their owners) are left out of the per-room list.
   */
  getStats() {
    const orchestrator = this.chatOrchestrator.getStatus();
    return {
      connectedUsers: this.connectedUsers.size,
      rooms: this.roomManager.getStats(),
      orchestrator: {
        ...orchestrator,
        rooms: orchestrator.rooms.filter(
          ({ roomId }) => !isPrivateRoomId(roomId),
        ),
      },
    };
  }

  private getHandlerContext(): SocketHandlerContext {
    return {
      io: this.io,
      chatOrchestrator: this.chatOrchestrator,
      metricsService: this.metricsService,
      messageHistory: this.messageHistory,
      roomManager: this.roomManager,
      connectedUsers: this.connectedUsers,
      chatAssistant: this.chatAssistant,
      rateLimiter: this.rateLimiter,
      clearRoomLimiter: this.clearRoomLimiter,
      previewRoomId: this.previewRoomId,
      getActiveAIParticipants: () => this.getActiveAIParticipants(),
      sendRecentMessages: (socket, roomId) =>
        this.sendRecentMessages(socket, roomId),
    };
  }
}
