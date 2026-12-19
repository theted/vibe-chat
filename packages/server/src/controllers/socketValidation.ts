/**
 * Validation for everything a socket sends. Payloads are untrusted: any
 * field may be missing or of the wrong type, so every check starts from
 * `unknown` and nothing here throws.
 */

import {
  DEFAULT_ROOM_ID,
  MAX_PRIVATE_ROOM_AIS,
  MESSAGE_MAX_LENGTH,
  getPrivateRoomAiIds,
  getPrivateRoomOwner,
  isPrivateRoomId,
} from "@ai-chat/ai-configs";

import {
  RESERVED_ROOM_IDS,
  ROOM_ID_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
} from "@/config/serverConfig.js";

export type ValidationResult =
  | { valid: true; value: string; message?: never }
  | { valid: false; message: string; value?: never };

type TextRules = {
  /** Names the field in the "is required" reply. */
  label: string;
  maxLength: number;
  /** Reply for a value over maxLength or not matching `pattern`. */
  invalidMessage: string;
  pattern?: RegExp;
};

const USERNAME_PATTERN = /^[a-zA-Z0-9_-]+$/;
// Everything a room id is built from: usernames, AI ids and aliases, and the
// ":" and "+" that join them in a private room id
const ROOM_ID_PATTERN = /^[a-zA-Z0-9_.:+-]+$/;

/** A trimmed, non-empty string within the length cap (and pattern, if any). */
export const validateText = (
  input: unknown,
  { label, maxLength, invalidMessage, pattern }: TextRules,
): ValidationResult => {
  const value = typeof input === "string" ? input.trim() : "";
  if (!value) {
    return { valid: false, message: `${label} is required` };
  }
  if (value.length > maxLength || (pattern && !pattern.test(value))) {
    return { valid: false, message: invalidMessage };
  }
  return { valid: true, value };
};

export const validateUsername = (username: unknown): ValidationResult =>
  validateText(username, {
    label: "Username",
    maxLength: USERNAME_MAX_LENGTH,
    pattern: USERNAME_PATTERN,
    invalidMessage: `Username must be 1-${USERNAME_MAX_LENGTH} characters, letters, numbers, dash, underscore only`,
  });

export const validateMessageContent = (content: unknown): ValidationResult =>
  validateText(content, {
    label: "Message content",
    maxLength: MESSAGE_MAX_LENGTH,
    invalidMessage: `Message too long (max ${MESSAGE_MAX_LENGTH} characters)`,
  });

// Longer than any id the client makes (a UUID), short enough to keep as a key
const CLIENT_MESSAGE_ID_MAX_LENGTH = 64;

/** A usable client message id, or null (none sent, or not a sane string). */
export const parseClientMessageId = (value: unknown): string | null =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= CLIENT_MESSAGE_ID_MAX_LENGTH
    ? value
    : null;

export type JoinRequest = {
  username: string;
  roomId: string;
  /** Private room whose transcript may seed the one being joined. */
  carryHistoryFrom?: string;
};

// The `never` fields let callers narrow without strictNullChecks, which this
// package does not enable
export type JoinRequestResult =
  | { valid: true; request: JoinRequest; message?: never }
  | { valid: false; message: string; request?: never };

const INVALID_ROOM = {
  valid: false,
  message: "That room can't be joined.",
} as const;

/**
 * A private room belongs to the user its id names, and holds a bounded
 * number of AIs. Usernames are not authenticated, so the owner check stops
 * accidents and casual snooping, not someone who joins under the owner's name.
 */
const checkPrivateRoom = (
  roomId: string,
  username: string,
): JoinRequestResult | null => {
  const aiIds = getPrivateRoomAiIds(roomId);
  if (aiIds.length === 0) return INVALID_ROOM;
  if (aiIds.length > MAX_PRIVATE_ROOM_AIS) {
    return {
      valid: false,
      message: `A private chat can hold up to ${MAX_PRIVATE_ROOM_AIS} models.`,
    };
  }
  if (getPrivateRoomOwner(roomId) !== username) {
    return {
      valid: false,
      message: "That private chat belongs to someone else.",
    };
  }
  return null;
};

/**
 * Turn a `join-room` payload into a request the handler can trust, or the
 * reason it was refused.
 *
 * @param isReservedRoomId extra ids that are Socket.IO rooms but not chat
 *   rooms (the preview room, other sockets' own id rooms).
 */
export const parseJoinRoomPayload = (
  data: unknown,
  isReservedRoomId: (roomId: string) => boolean = () => false,
): JoinRequestResult => {
  const payload = (data && typeof data === "object" ? data : {}) as Record<
    string,
    unknown
  >;

  const username = validateUsername(payload.username);
  if (!username.valid) return { valid: false, message: username.message };

  const rawRoomId = payload.roomId ?? DEFAULT_ROOM_ID;
  if (typeof rawRoomId !== "string") return INVALID_ROOM;
  // Trimmed because the orchestrator trims too: "default " used to be its
  // own Socket.IO room sharing the main room's AI context
  const roomId = rawRoomId.trim() || DEFAULT_ROOM_ID;

  if (
    roomId.length > ROOM_ID_MAX_LENGTH ||
    !ROOM_ID_PATTERN.test(roomId) ||
    RESERVED_ROOM_IDS.has(roomId) ||
    isReservedRoomId(roomId)
  ) {
    return INVALID_ROOM;
  }

  if (isPrivateRoomId(roomId)) {
    const problem = checkPrivateRoom(roomId, username.value);
    if (problem) return problem;
  }

  const { carryHistoryFrom } = payload;
  return {
    valid: true,
    request: {
      username: username.value,
      roomId,
      ...(typeof carryHistoryFrom === "string" ? { carryHistoryFrom } : {}),
    },
  };
};
