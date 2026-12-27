/**
 * @ai-chat/ai-configs
 *
 * Centralized AI model configurations, emojis, and metadata.
 * Single source of truth for all AI participant definitions.
 */

// Types
export type {
  AiParticipant,
  AiParticipantStatus,
  AiDisplayInfo,
  AiDisplayInfoMap,
} from "./types.js";

// Participants
export {
  DEFAULT_AI_PARTICIPANTS,
  getParticipantById,
  getParticipantByAlias,
  getActiveParticipants,
} from "./participants.js";

// Display Info
export { AI_DISPLAY_INFO } from "./displayInfo.js";

// Lookups
export {
  AI_EMOJI_LOOKUP,
  AI_MENTION_MAPPINGS,
  resolveEmoji,
  resolveMentionTarget,
  isKnownMentionAlias,
} from "./lookups.js";

// Mention handles and "did you mean" suggestions
export {
  MENTION_SUGGESTION_LONG_KEY_LENGTH,
  MENTION_SUGGESTION_MIN_KEY_LENGTH,
  findMentionSuggestions,
  getEditDistance,
  suggestMentionHandle,
  toMentionHandle,
} from "./mentionHandles.js";
export type { MentionSuggestion } from "./mentionHandles.js";

// What counts as an @mention token (shared by server, core and client)
export {
  createMentionTokenRegex,
  findMentionTokens,
  replaceMentions,
} from "./mentionTokens.js";
export type { MentionToken } from "./mentionTokens.js";

// Alias utilities
export { normalizeAliasKey } from "./aliasUtils.js";

// Room id conventions (default room, private 1-1 and group rooms)
export {
  DEFAULT_ROOM_ID,
  MAX_PRIVATE_ROOM_AIS,
  PRIVATE_ROOM_AI_SEPARATOR,
  PRIVATE_ROOM_PREFIX,
  isPrivateRoomId,
  buildPrivateRoomId,
  getPrivateRoomAiIds,
  getPrivateRoomOwner,
  normalizeRoomId,
} from "./rooms.js";

// Limits shared by client and server
export { MESSAGE_MAX_LENGTH } from "./limits.js";

// Socket wire-protocol events
export { JOIN_REFUSED_FOR_NOW, SOCKET_EVENTS } from "./socketEvents.js";
export type { UserMessageAck } from "./socketEvents.js";

// Socket wire-protocol types
export type {
  ChatMessageBase,
  LastPromptPayload,
  RoomAIStatusPayload,
  RoomClearedPayload,
  WirePromptMessage,
  WirePromptRecord,
  WireSenderType,
} from "./wireTypes.js";

// Environment/flag utilities
export { parseBooleanFlag } from "./envUtils.js";
