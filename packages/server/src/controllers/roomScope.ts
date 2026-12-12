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

export type RoomAIScope = {
  /** The room id asked for a private chat, whether or not one could be set up. */
  requestedPrivate: boolean;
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
  const requestedAiIds = getPrivateRoomAiIds(roomId);

  if (requestedAiIds.length === 0) {
    chatOrchestrator.clearRoomAllowedAIs(roomId);
    return { requestedPrivate: false, privateAiIds: [], unavailableAiIds: [] };
  }

  const resolved = requestedAiIds.map((token) => ({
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
    // Nobody in the room id can answer: fall back to an ordinary room rather
    // than a private chat that stays silent.
    chatOrchestrator.clearRoomAllowedAIs(roomId);
    return { requestedPrivate: true, privateAiIds, unavailableAiIds };
  }

  chatOrchestrator.setRoomAllowedAIs(roomId, privateAiIds);
  if (privateAiIds.length === 1) {
    chatOrchestrator.setRoomDirectOnly(roomId, true);
  } else {
    chatOrchestrator.setRoomPrivateGroup(roomId, true);
  }
  return { requestedPrivate: true, privateAiIds, unavailableAiIds };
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
  Boolean(fromRoomId) &&
  fromRoomId !== toRoomId &&
  getPrivateRoomOwner(fromRoomId ?? "") === username &&
  getPrivateRoomOwner(toRoomId) === username;
