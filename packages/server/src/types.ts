import type { ChatMessageBase } from "@ai-chat/ai-configs";

// Shared wire fields come from ChatMessageBase; the rest is server-internal
export type ChatMessage = ChatMessageBase & {
  normalizedAlias?: string;
  priority?: number;
  suppressAIResponses?: boolean;
  storedAt?: number;
  isInternalResponder?: boolean;
  provider?: string;
};

export type RoomUserData = {
  username: string;
  joinedAt: number;
};

export type ConnectedUser = RoomUserData & {
  roomId: string;
};

export type RoomParticipant = RoomUserData & {
  socketId: string;
};

export type RoomData = {
  id: string;
  name: string;
  topic: string;
  participants: Map<string, RoomParticipant>;
  createdAt: number;
  maxParticipants: number;
  isActive: boolean;
};

export type RoomSummary = {
  id: string;
  name: string;
  topic: string;
  participantCount: number;
  maxParticipants: number;
  createdAt: number;
  isActive: boolean;
};

export type RoomStats = {
  totalRooms: number;
  activeRooms: number;
  totalParticipants: number;
  avgParticipantsPerRoom: number;
};

export type RateLimitWindow = {
  windowMs: number;
  maxMessages: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterMs?: number;
  /** The window that blocked the request (the one with the longest wait). */
  limit?: RateLimitWindow;
};

export type ChatAssistantMetadata = {
  sender: string;
  displayName: string;
  alias: string;
  normalizedAlias: string;
  aiId: string;
  aiName: string;
};

export type MessageHistoryEntry = {
  type: "ai" | "user";
  timestamp: number;
};

export type MetricsSnapshot = {
  totalAIMessages: number;
  totalUserMessages: number;
  totalMessages: number;
  messagesPerMinute: number;
  activeUsers: number;
  activeRooms: number;
  providerModelStats?: ProviderModelStats[];
  errorLogs?: PublicErrorLogEntry[];
};

export type MetricsHistoryEntry = {
  timestamp: number;
  aiMessages: number;
  userMessages: number;
  totalMessages: number;
};

export type ProviderModelStats = {
  provider: string;
  model: string;
  requests: number;
  errors: number;
  meanResponseTimeMs: number;
};

export type ProviderErrorLogEntry = {
  provider: string;
  model: string;
  message: string;
  timestamp: number;
};

/** Coarse error kind the public dashboard shows instead of the raw text. */
export type ProviderErrorKind =
  | "timeout"
  | "billing"
  | "rate-limit"
  | "auth"
  | "unavailable"
  | "provider"
  | "bad-response"
  | "other";

/** What leaves the server: no raw provider message (see publicErrorLogs.ts). */
export type PublicErrorLogEntry = Omit<ProviderErrorLogEntry, "message"> & {
  kind: ProviderErrorKind;
};

export type ActiveAIParticipant = {
  id: string;
  name: string;
  displayName: string;
  alias: string;
  mentionAlias: string;
  normalizedAlias: string;
  emoji?: string;
  provider?: string;
  status: "active" | "inactive";
};

// Socket event payload types

export type ChatAssistantOrigin = {
  type?: "user" | "ai" | string;
  sender?: string;
  username?: string;
  aiId?: string;
  isInternalResponder?: boolean;
};

export type TriggerChatAssistantPayload = {
  roomId: string;
  content: string;
  origin?: ChatAssistantOrigin;
};

export type UserMessagePayload = {
  content?: string;
  /** The message this one quote-replies to. */
  replyToMessageId?: string;
  /**
   * The client's id for this message, the same on a resend, so a resend of
   * one already posted is dropped. Optional: older clients send none.
   */
  clientMessageId?: string;
};
