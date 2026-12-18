import type { ChatOrchestrator } from "@ai-chat/core";
import type { Server, Socket } from "socket.io";

import type { RoomManager } from "@/managers/RoomManager.js";
import type { ChatAssistantHandler } from "@/controllers/ChatAssistantHandler.js";
import type { MessageHistoryService } from "@/services/MessageHistoryService.js";
import type { MetricsService } from "@/services/MetricsService.js";
import type { RateLimiter } from "@/services/RateLimiter.js";
import type { RecentMessageIds } from "@/services/recentMessageIds.js";
import type { ActiveAIParticipant, ConnectedUser } from "@/types.js";

export type SocketHandlerContext = {
  io: Server;
  chatOrchestrator: ChatOrchestrator;
  metricsService: MetricsService;
  messageHistory: MessageHistoryService;
  roomManager: RoomManager;
  connectedUsers: Map<string, ConnectedUser>;
  chatAssistant: ChatAssistantHandler;
  rateLimiter: RateLimiter;
  /** One /clear per room per CLEAR_ROOM_COOLDOWN_MS */
  clearRoomLimiter: RateLimiter;
  /** Client message ids already posted, so a resend isn't posted twice */
  recentMessageIds: RecentMessageIds;
  previewRoomId: string;
  getActiveAIParticipants: () => ActiveAIParticipant[];
  sendRecentMessages: (socket: Socket, roomId?: string) => Promise<void>;
};
