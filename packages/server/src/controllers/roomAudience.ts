/**
 * Who gets to see a room, and what they are shown of it.
 */

import { DEFAULT_ROOM_ID } from "@ai-chat/ai-configs";

import type { RoomManager } from "@/managers/RoomManager.js";
import type { RoomParticipant } from "@/types.js";

/** A participant as clients see one: no socket id, which addresses a socket. */
export type PublicParticipant = Pick<RoomParticipant, "username" | "joinedAt">;

export const toPublicParticipants = (
  participants: RoomParticipant[],
): PublicParticipant[] =>
  participants.map(({ username, joinedAt }) => ({ username, joinedAt }));

export const getPublicParticipants = (
  roomManager: RoomManager,
  roomId: string,
): PublicParticipant[] =>
  // People are listed, not sockets: a second tab is the same person
  toPublicParticipants([
    ...new Map(
      roomManager
        .getRoomParticipants(roomId)
        .map((participant) => [participant.username, participant]),
    ).values(),
  ]);

/**
 * Guests who have not joined read the main room through the preview room.
 * Only the main room has that audience: a private chat's messages, typing
 * and clears must never reach it.
 */
export const hasPreviewAudience = (roomId: string): boolean =>
  roomId === DEFAULT_ROOM_ID;

/** Socket.IO rooms to emit a room's events to: the room, plus its preview. */
export const getRoomAudience = (
  roomId: string,
  previewRoomId: string,
): string[] =>
  hasPreviewAudience(roomId) ? [roomId, previewRoomId] : [roomId];
