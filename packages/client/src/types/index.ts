/**
 * Shared TypeScript type definitions for the client application
 */

import type {
  ChatMessageBase,
  RoomAIStatusPayload,
  WireSenderType,
} from "@ai-chat/ai-configs";

// Message types — the client never receives "assistant" messages
export type SenderType = Exclude<WireSenderType, "assistant">;

// Shared wire fields come from ChatMessageBase; the client narrows id and
// timestamp to required (the server always sets them before emitting) and
// adds display-only extras.
export interface Message extends ChatMessageBase {
  id: string;
  senderType: SenderType;
  timestamp: number;
  modelName?: string;
  aiEmoji?: string;
}

// Participant types
/** A person in a room, as the server lists them. */
export interface Participant {
  username: string;
  joinedAt?: number;
}

export interface TypingUser {
  id: string;
  name: string;
  displayName: string;
  normalized: string;
  type: "user";
  isLocal: boolean;
}

export interface TypingAI {
  id: string;
  name: string;
  displayName: string;
  alias: string;
  normalizedAlias: string;
  type: "ai";
  emoji?: string;
}

// Connection types
export interface ConnectionStatus {
  connected: boolean;
  socketId?: string;
  reason?: string;
}

// Room types
export interface RoomInfo {
  topic: string;
  roomId?: string;
  /**
   * The AIs the server actually scoped this room to, empty or undefined for
   * an ordinary room. Server truth: models a private room id names but this
   * server never loaded are left out.
   */
  privateAiIds?: string[];
}

// AI status types
/** A room's AI reply budget, as the server reports it. */
export type AIStatus = RoomAIStatusPayload;

// Toast types
export type ToastType = "success" | "info" | "warning" | "error";
export type ShowToast = (message: string, type?: ToastType) => void;

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

// Theme types
export type Theme = "light" | "dark";

// Dialog position
export interface DialogPosition {
  x: number;
  y: number;
}

// Metrics types for Dashboard
export interface ProviderModelStat {
  provider: string;
  model: string;
  requests: number;
  errors: number;
  meanResponseTimeMs: number;
}

// Mirrors the server's ProviderErrorKind: the dashboard is public, so the
// server sends a coarse kind and never the provider's raw error text
export type ProviderErrorKind =
  | "timeout"
  | "billing"
  | "rate-limit"
  | "auth"
  | "unavailable"
  | "provider"
  | "bad-response"
  | "other";

export interface ErrorLogEntry {
  provider: string;
  model: string;
  timestamp: number;
  // Absent from servers that predate the redaction
  kind?: ProviderErrorKind;
}

export interface DashboardMetrics {
  totalAIMessages: number;
  totalUserMessages: number;
  totalMessages: number;
  messagesPerMinute: number;
  activeUsers: number;
  activeRooms: number;
  providerModelStats: ProviderModelStat[];
  errorLogs: ErrorLogEntry[];
  uptime: number;
  timestamp: number;
  // Epoch ms of the last deploy; null when unknown (local runs). Absent from
  // servers that predate it
  deployedAt?: number | null;
  // The running release ("v1.2.0"); null or absent like deployedAt
  version?: string | null;
}

/** A message the server refused after the composer had cleared it. */
export interface RejectedDraft {
  content: string;
  /** Tells two refusals of the same text apart */
  rejectedAt: number;
}

/** A private chat's cast, as the sidebar needs it. */
export interface PrivateRoster {
  /** Participant ids of the models in the chat */
  memberIds: string[];
  /** The chat holds as many models as it can; no more can be added */
  isFull: boolean;
}
