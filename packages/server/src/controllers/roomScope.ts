/**
 * What a room id means for the orchestrator: which AIs may speak in it, and
 * what the clients in it are told about its AI budget.
 */

import type { ChatOrchestrator, RoomAIStatus } from "@ai-chat/core";
import {
  getPrivateRoomAiIds,
  getPrivateRoomOwner,
  normalizeAliasKey,
  type RoomAIStatusPayload,
} from "@ai-chat/ai-configs";

/** The part of a room's AI budget clients show (see RoomAIStatusPayload). */
export const toAIStatusPayload = ({
  roomId,
  isAsleep,
  sleepReason,
  remaining,
  maxMessages,
  messageCount,
}: RoomAIStatus): RoomAIStatusPayload => ({
  roomId,
  status: isAsleep ? "sleeping" : "active",
  ...(sleepReason ? { reason: sleepReason } : {}),
  remaining,
  maxMessages,
  messageCount,
});

type RoomAIScope = {
  /** The AIs now scoped to the room; empty if the room is unscoped. */
  privateAiIds: string[];
  /** AIs the room id names that this server never loaded (or has dropped). */
  unavailableAiIds: string[];
};

/** Match a room id's AI token to a loaded AI, by id or by normalised alias. */
const resolveRoomAiId = (
  chatOrchestrator: ChatOrchestrator,
  token: string,
): string | null => {
  if (chatOrchestrator.aiServices.has(token)) return token;
  return (
    chatOrchestrator.findAIByNormalizedAlias(normalizeAliasKey(token))?.id ??
    null
  );
};

/**
 * Point a room at the AI(s) allowed to speak in it. A private room naming one
 * AI becomes direct-only, so that model answers the user once per message and
 * never chats in the background. A private room naming several becomes a
 * private group: it runs like the main room, with only its members.
 *
 * The result lets the caller tell the client what actually happened: AIs this
 * server never loaded are left out, a group down to one model runs as a 1-1
 * chat, and a room with none left degrades to an ordinary room - the UI must
 * not promise a private chat it is not getting.
 */
export const applyRoomAIScope = (
  chatOrchestrator: ChatOrchestrator,
  roomId: string,
): RoomAIScope => {
  const resolved = getPrivateRoomAiIds(roomId).map((token) => ({
    token,
    aiId: resolveRoomAiId(chatOrchestrator, token),
  }));
  const privateAiIds = [
    ...new Set(resolved.flatMap(({ aiId }) => (aiId ? [aiId] : []))),
  ];
  const unavailableAiIds = resolved
    .filter(({ aiId }) => !aiId)
    .map(({ token }) => token);

  if (unavailableAiIds.length > 0) {
    console.warn(
      `Private room "${roomId}" names unknown AIs (${unavailableAiIds.join(", ")}) - leaving them out`,
    );
  }

  if (privateAiIds.length === 0) {
    // Not a private room, or nobody in the room id can answer: that falls
    // back to an ordinary room rather than a private chat that stays silent
    chatOrchestrator.clearRoomAllowedAIs(roomId);
    return { privateAiIds, unavailableAiIds };
  }

  chatOrchestrator.setRoomAllowedAIs(roomId, privateAiIds);
  if (privateAiIds.length === 1) {
    chatOrchestrator.setRoomDirectOnly(roomId, true);
  } else {
    chatOrchestrator.setRoomPrivateGroup(roomId, true);
  }
  return { privateAiIds, unavailableAiIds };
};

/**
 * What to tell the user when the private chat they asked for is not quite
 * what they got, or null when every model they named is there.
 */
export const describeScopeProblem = ({
  privateAiIds,
  unavailableAiIds,
}: RoomAIScope): string | null => {
  if (unavailableAiIds.length === 0) return null;

  const isSingle = unavailableAiIds.length === 1;
  if (privateAiIds.length === 0) {
    const subject = isSingle ? "That model isn't" : "None of those models are";
    return `${subject} available right now, so this room behaves like the main room.`;
  }
  return `${unavailableAiIds.join(", ")} ${isSingle ? "isn't" : "aren't"} available right now, so ${
    isSingle ? "it's" : "they're"
  } not in this chat.`;
};

/**
 * Whether joining toRoomId may bring fromRoomId's transcript along: only
 * between two different private rooms of the user who is joining. Usernames
 * aren't authenticated, so this keeps one user's chat from landing in
 * another's by mistake rather than guarding against a determined caller.
 */
export const canCarryHistory = (
  fromRoomId: string | undefined,
  toRoomId: string,
  username: string,
): fromRoomId is string =>
  fromRoomId !== undefined &&
  fromRoomId !== toRoomId &&
  getPrivateRoomOwner(fromRoomId) === username &&
  getPrivateRoomOwner(toRoomId) === username;
