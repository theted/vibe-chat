/**
 * Who hears about a room's events.
 */

import { DEFAULT_ROOM_ID } from "@ai-chat/ai-configs";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";

/**
 * Guests who have not joined read the main room through the preview room.
 * Only the main room has that audience: a private chat's messages, typing
 * and clears must never reach it.
 */
export const hasPreviewAudience = (roomId: string): boolean =>
  roomId === DEFAULT_ROOM_ID;

/** Socket.IO rooms to emit a room's events to: the room, plus its preview. */
export const getRoomAudience = (roomId: string): string[] =>
  hasPreviewAudience(roomId) ? [roomId, PREVIEW_ROOM_ID] : [roomId];
