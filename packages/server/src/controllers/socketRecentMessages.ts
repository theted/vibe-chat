/**
 * A room's transcript: reading it, sending it to a socket, and carrying it
 * into a new private room.
 */

import type { Socket } from "socket.io";
import { DEFAULT_ROOM_ID, SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { ChatMessage } from "@/types.js";
import { warnSocketError } from "@/utils/socketErrors.js";
import { buildRoomSnapshot } from "./roomSnapshot.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

export const getRecentMessages = (
  {
    chatOrchestrator,
    messageHistory,
  }: Pick<SocketHandlerContext, "chatOrchestrator" | "messageHistory">,
  roomId: string,
): Promise<ChatMessage[]> =>
  messageHistory.getRecentMessages(roomId, chatOrchestrator.contextManager);

/**
 * Send a room's history and state to one socket. Never throws: a room whose
 * history can't be read is still usable.
 */
export const sendRecentMessages = async (
  context: SocketHandlerContext,
  socket: Socket,
  roomId: string,
): Promise<void> => {
  try {
    const messages = await getRecentMessages(context, roomId);
    // The read is async: a socket that has moved to another room meanwhile
    // must not have that room's transcript replaced by this one. A socket
    // that has not joined is previewing the main room.
    const currentRoomId =
      context.connectedUsers.get(socket.id)?.roomId ?? DEFAULT_ROOM_ID;
    if (currentRoomId !== roomId) return;

    socket.emit(SOCKET_EVENTS.RECENT_MESSAGES, {
      ...buildRoomSnapshot(context, roomId),
      messages,
    });
  } catch (error) {
    warnSocketError("Failed to send recent messages", error);
  }
};

/**
 * Seed a new private room with the one the user came from, unless it already
 * has a conversation. The client reads Redis (or the orchestrator's context
 * without Redis) and the models read the orchestrator's context, so both get
 * the copy - and both are judged empty by what the client would be shown.
 */
export const carryRoomHistory = async (
  context: SocketHandlerContext,
  fromRoomId: string,
  toRoomId: string,
): Promise<void> => {
  const existing = await getRecentMessages(context, toRoomId);
  if (existing.length > 0) return;

  await context.messageHistory.copyRoomHistory(fromRoomId, toRoomId);
  context.chatOrchestrator.copyRoomContext(fromRoomId, toRoomId);
};
