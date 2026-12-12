import type { ChatOrchestrator } from "@ai-chat/core";
import type { Socket } from "socket.io";
import { DEFAULT_ROOM_ID, SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { MessageHistoryService } from "@/services/MessageHistoryService.js";
import type { ChatMessage } from "@/types.js";
import { warnSocketError } from "@/utils/socketErrors.js";
import { buildRoomSnapshot, type RoomSnapshotSource } from "./roomSnapshot.js";

export const getRecentMessages = (
  messageHistory: MessageHistoryService,
  chatOrchestrator: ChatOrchestrator,
  roomId = DEFAULT_ROOM_ID,
): Promise<ChatMessage[]> =>
  messageHistory.getRecentMessages(roomId, chatOrchestrator.contextManager);

/**
 * Send a room's history and state to one socket.
 *
 * @param options.isStillWanted checked after the history is read: the read
 *   is async, and a socket that has moved to another room meanwhile must not
 *   have that room's transcript replaced by this one.
 */
export const sendRecentMessages = async (
  socket: Socket,
  roomId: string,
  options: RoomSnapshotSource & {
    messageHistory: MessageHistoryService;
    isStillWanted?: () => boolean;
  },
): Promise<void> => {
  try {
    const messages = await getRecentMessages(
      options.messageHistory,
      options.chatOrchestrator,
      roomId,
    );
    if (options.isStillWanted && !options.isStillWanted()) return;

    socket.emit(SOCKET_EVENTS.RECENT_MESSAGES, {
      ...buildRoomSnapshot(options, roomId),
      messages,
    });
  } catch (error) {
    warnSocketError("Failed to send recent messages", error);
  }
};
