import type { ChatOrchestrator } from "@ai-chat/core";
import type { Server } from "socket.io";

import type { RoomManager } from "@/managers/RoomManager.js";
import type { MessageHistoryService } from "@/services/MessageHistoryService.js";
import type { MetricsService } from "@/services/MetricsService.js";
import type { RateLimiter } from "@/services/RateLimiter.js";
import type { RecentMessageIds } from "@/services/recentMessageIds.js";
import type { ConnectedUser } from "@/types.js";
import type { ChatAssistantHandler } from "./ChatAssistantHandler.js";

/** What the socket handlers share: one per server, built by SocketController. */
export type SocketHandlerContext = {
  io: Server;
  chatOrchestrator: ChatOrchestrator;
  metricsService: MetricsService;
  messageHistory: MessageHistoryService;
  roomManager: RoomManager;
  /** Socket id -> the user it joined as, and where */
  connectedUsers: Map<string, ConnectedUser>;
  /** Null when this server runs without @Chat */
  chatAssistant: ChatAssistantHandler | null;
  rateLimiter: RateLimiter;
  /** One /clear per room per CLEAR_ROOM_COOLDOWN_MS */
  clearRoomLimiter: RateLimiter;
  /** Client message ids already posted, so a resend isn't posted twice */
  recentMessageIds: RecentMessageIds;
};
