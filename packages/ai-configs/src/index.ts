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
  getActiveParticipants,
} from "./participants.js";

// Display Info
export { AI_DISPLAY_INFO } from "./displayInfo.js";

// Lookups
export { AI_MENTION_MAPPINGS } from "./mentionMappings.js";
export {
  AI_EMOJI_LOOKUP,
  resolveEmoji,
  resolveMentionTarget,
} from "./lookups.js";

// Mention handles and "did you mean" suggestions
export {
  findMentionSuggestions,
  suggestMentionHandle,
  toMentionHandle,
  toMentionKey,
} from "./mentionHandles.js";
export type { MentionSuggestion } from "./mentionHandles.js";

// What counts as an @mention token (shared by server, core and client)
export { findMentionTokens, replaceMentions } from "./mentionTokens.js";

// Alias utilities
export { normalizeAliasKey } from "./aliasUtils.js";

// Room id conventions (default room, private 1-1 and group rooms)
export {
  DEFAULT_ROOM_ID,
  MAX_PRIVATE_ROOM_AIS,
  isPrivateRoomId,
  buildPrivateRoomId,
  getPrivateRoomAiIds,
  getPrivateRoomOwner,
  normalizeRoomId,
} from "./rooms.js";

// The rule for people's names
export {
  USERNAME_MAX_LENGTH,
  USERNAME_RULE,
  getUsernameHandles,
  isValidUsername,
  normalizeUsername,
} from "./usernames.js";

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
