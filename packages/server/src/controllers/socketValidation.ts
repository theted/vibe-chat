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

/** What came of checking a payload: a value to trust, or what to reply. */
type Parsed<T> = { valid: true; value: T } | { valid: false; message: string };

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
const validateText = (
  input: unknown,
  { label, maxLength, invalidMessage, pattern }: TextRules,
): Parsed<string> => {
  const value = typeof input === "string" ? input.trim() : "";
  if (!value) {
    return { valid: false, message: `${label} is required` };
  }
  if (value.length > maxLength || (pattern && !pattern.test(value))) {
    return { valid: false, message: invalidMessage };
  }
  return { valid: true, value };
};

const validateUsername = (username: unknown): Parsed<string> =>
  validateText(username, {
    label: "Username",
    maxLength: USERNAME_MAX_LENGTH,
    pattern: USERNAME_PATTERN,
    invalidMessage: `Username must be 1-${USERNAME_MAX_LENGTH} characters, letters, numbers, dash, underscore only`,
  });

const validateMessageContent = (content: unknown): Parsed<string> =>
  validateText(content, {
    label: "Message content",
    maxLength: MESSAGE_MAX_LENGTH,
    invalidMessage: `Message too long (max ${MESSAGE_MAX_LENGTH} characters)`,
  });

// Longer than any id the client makes (a UUID), short enough to keep as a key
const CLIENT_MESSAGE_ID_MAX_LENGTH = 64;

/** A payload's fields, none if the client sent something else entirely. */
const toFields = (data: unknown): Record<string, unknown> =>
  data && typeof data === "object" ? { ...data } : {};

const toOptionalString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

export type UserMessageRequest = {
  content: string;
  /** The message this one quote-replies to. */
  replyToMessageId?: string;
  /** The client's id for this message, the same on a resend. */
  clientMessageId?: string;
};

/**
 * Turn a `user-message` payload into a message the handler can trust, or the
 * reason it was refused. An unusable id is left out, not a refusal: older
 * clients send none.
 */
export const parseUserMessagePayload = (
  data: unknown,
): Parsed<UserMessageRequest> => {
  const fields = toFields(data);
  const content = validateMessageContent(fields.content);
  if (!content.valid) return content;

  const clientMessageId = toOptionalString(fields.clientMessageId);
  const isUsableId =
    clientMessageId && clientMessageId.length <= CLIENT_MESSAGE_ID_MAX_LENGTH;
  return {
    valid: true,
    value: {
      content: content.value,
      replyToMessageId: toOptionalString(fields.replyToMessageId),
      clientMessageId: isUsableId ? clientMessageId : undefined,
    },
  };
};

export type JoinRequest = {
  username: string;
  roomId: string;
  /** Private room whose transcript may seed the one being joined. */
  carryHistoryFrom?: string;
};

const INVALID_ROOM_MESSAGE = "That room can't be joined.";

/**
 * Why this user can't join a private room, or null. A private room belongs to
 * the user its id names, and holds a bounded number of AIs. Usernames are not
 * authenticated, so the owner check stops accidents and casual snooping, not
 * someone who joins under the owner's name.
 */
const checkPrivateRoom = (roomId: string, username: string): string | null => {
  const aiIds = getPrivateRoomAiIds(roomId);
  if (aiIds.length === 0) return INVALID_ROOM_MESSAGE;
  if (aiIds.length > MAX_PRIVATE_ROOM_AIS) {
    return `A private chat can hold up to ${MAX_PRIVATE_ROOM_AIS} models.`;
  }
  if (getPrivateRoomOwner(roomId) !== username) {
    return "That private chat belongs to someone else.";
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
): Parsed<JoinRequest> => {
  const fields = toFields(data);
  const username = validateUsername(fields.username);
  if (!username.valid) return username;

  const rawRoomId = fields.roomId ?? DEFAULT_ROOM_ID;
  if (typeof rawRoomId !== "string") {
    return { valid: false, message: INVALID_ROOM_MESSAGE };
  }
  // Trimmed because the orchestrator trims too: "default " used to be its
  // own Socket.IO room sharing the main room's AI context
  const roomId = rawRoomId.trim() || DEFAULT_ROOM_ID;

  if (
    roomId.length > ROOM_ID_MAX_LENGTH ||
    !ROOM_ID_PATTERN.test(roomId) ||
    RESERVED_ROOM_IDS.has(roomId) ||
    isReservedRoomId(roomId)
  ) {
    return { valid: false, message: INVALID_ROOM_MESSAGE };
  }

  if (isPrivateRoomId(roomId)) {
    const problem = checkPrivateRoom(roomId, username.value);
    if (problem) return { valid: false, message: problem };
  }

  return {
    valid: true,
    value: {
      username: username.value,
      roomId,
      carryHistoryFrom: toOptionalString(fields.carryHistoryFrom),
    },
  };
};
