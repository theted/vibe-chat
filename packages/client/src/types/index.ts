/**
 * Shared TypeScript type definitions for the client application
 */

import type { FormEvent, SVGProps } from "react";
import type {
  ChatMessageBase,
  RoomAIStatusPayload,
  WireSenderType,
} from "@ai-chat/ai-configs";

// Re-export AI participant types from config
export type {
  AiParticipant,
  AiParticipantStatus,
} from "@/config/aiParticipants";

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
export interface Participant {
  username: string;
  socketId?: string;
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

export type TypingParticipant = TypingUser | TypingAI;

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
  participants?: Participant[];
  aiParticipants?: AiParticipant[];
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
}

// Import for AiParticipant type
import type { AiParticipant } from "@/config/aiParticipants";

// Component prop types - ChatView
export interface ChatViewProps {
  theme: Theme;
  toggleTheme: () => void;
  connectionStatus: ConnectionStatus;
  roomInfo: RoomInfo;
  username: string;
  isAuthenticated: boolean;
  /** Joined, but rejoining the room after a dropped connection */
  isRejoining?: boolean;
  participants: Participant[];
  /** null while the server has not reported its roster yet. */
  aiParticipants?: AiParticipant[] | null;
  messages: Message[];
  typingUsers: TypingUser[];
  typingAIs: TypingAI[];
  /** The current room's AI reply budget, once the server has reported it */
  aiStatus?: AIStatus | null;
  onLogout: () => void;
  onJoin: (event: FormEvent<HTMLFormElement>) => void;
  onUsernameChange: (username: string) => void;
  /** False when the message was refused before sending; the draft stays. */
  onSendMessage: (content: string, replyToMessageId?: string) => boolean;
  /** A sent message the server refused, to put back in the composer */
  rejectedDraft?: RejectedDraft | null;
  onTypingStart: () => void;
  onTypingStop: () => void;
  /**
   * Picking a model in the sidebar: starts a 1-1 chat from the main room, and
   * adds or removes the model inside a private chat.
   */
  onModelSelect?: (ai: AiParticipant) => void;
  /** Leaves the current private chat and rejoins the main room. */
  onPrivateConversationEnd?: () => void;
  isPrivateChat?: boolean;
  /** The models in the private chat that are known participants. */
  privateChatAis?: AiParticipant[];
  /** Who is in the private chat, for the sidebar; null in the main room. */
  privateRoster?: PrivateRoster | null;
  error: string | null;
}

/** A message the server refused after the composer had cleared it. */
export interface RejectedDraft {
  content: string;
  /** Tells two refusals of the same text apart */
  rejectedAt: number;
}

// Component prop types - MessageInput
export interface MessageInputProps {
  /** Id of a note that describes the composer, e.g. the @Chat tip */
  describedBy?: string;
  /** False when the message was refused before sending; the draft stays. */
  onSendMessage: (content: string) => boolean;
  /** A sent message the server refused, to put back in the composer */
  restoredDraft?: RejectedDraft | null;
  disabled?: boolean;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  /** The message being quote-replied to, shown above the composer */
  replyingTo?: Message | null;
  onCancelReply?: () => void;
  aiParticipants?: AiParticipant[];
  /** People in the room, so mentioning one never draws a "did you mean" */
  usernames?: string[];
}

// Component prop types - ChatMessage
export interface ChatMessageProps {
  message: Message;
  aiParticipants?: AiParticipant[];
  /** People whose @mentions chip (see getMentionableUsernames) */
  participantMentions?: string[];
  /** The message this one replies to, when still in the loaded history */
  quotedMessage?: Message;
  /** Same sender as the row above: render without name and avatar */
  isContinuation?: boolean;
  /** Starts a quote-reply to this message; no reply button without it */
  onReply?: (message: Message) => void;
  /** Scrolls to a loaded message, for clicking a reply's quote */
  onJumpToMessage?: (messageId: string) => void;
  /** Flashed after a jump landed on it */
  isHighlighted?: boolean;
  /** The reader is mentioned or quoted here */
  isForReader?: boolean;
  /** First message to arrive while the reader was scrolled up */
  isFirstUnread?: boolean;
  /** Very long answers are folded */
  isFoldable?: boolean;
}

// Component prop types - ParticipantsList
/** A private chat's cast, as the sidebar needs it. */
export interface PrivateRoster {
  /** Participant ids of the models in the chat */
  memberIds: string[];
  /** The chat holds as many models as it can; no more can be added */
  isFull: boolean;
}

export interface ParticipantsListProps {
  participants?: Participant[];
  aiParticipants?: AiParticipant[];
  typingUsers?: TypingUser[];
  typingAIs?: TypingAI[];
  isVisible?: boolean;
  onAISelect?: (ai: AiParticipant) => void;
  /** The private chat's cast, highlighted in the list; null in the main room. */
  privateRoster?: PrivateRoster | null;
  /** "drawer" fills its container instead of hiding below lg */
  variant?: "sidebar" | "drawer";
  /** Shows a close button in the header when given */
  onClose?: () => void;
}

// Component prop types - TypingIndicator
export interface TypingIndicatorProps {
  typingUsers?: TypingUser[];
  typingAIs?: TypingAI[];
  /** Resolves typing models to their voice colour */
  aiParticipants?: AiParticipant[];
}

// Component prop types - AISelectionDialog
export interface AISelectionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (aiName: string) => void;
  searchTerm?: string;
  position?: DialogPosition;
}

// Component prop types - ToastContainer
export interface ToastContainerProps {
  toasts: Toast[];
}

// Component prop types - LoadingOverlay
export interface LoadingOverlayProps {
  visible: boolean;
  message?: string;
}

// Component prop types - SectionHeader
export interface SectionHeaderProps {
  title: string;
  count: number;
}

// Icon types
export type IconStyleVariant = "classic" | "modern";

export interface IconVariantConfig {
  strokeWidth: number;
  paths: string[];
}

export interface IconDefinition {
  classic?: IconVariantConfig;
  modern?: IconVariantConfig;
}

export type IconName =
  | "chat"
  | "topic"
  | "arrow-down"
  | "participants"
  | "users"
  | "monitor"
  | "info"
  | "cog"
  | "dashboard"
  | "login"
  | "logout"
  | "chevron-right"
  | "chevron-down"
  | "reply"
  | "x-mark"
  | "plus"
  | "send"
  | "sparkle"
  | "moon"
  | "sun"
  | "alert"
  | "tag"
  | "contrast";

// Any other SVG attribute (onClick, aria-*, data-*) is passed through to <svg>
export interface IconProps extends Omit<
  SVGProps<SVGSVGElement>,
  "name" | "strokeWidth"
> {
  name?: IconName;
  className?: string;
  strokeWidth?: number;
  styleVariant?: IconStyleVariant;
  paths?: string[];
}
