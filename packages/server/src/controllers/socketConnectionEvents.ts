import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { createDropNotice, createEventFloodGuard } from "./eventFloodGuard.js";
import {
  handleClearRoom,
  handleGetLastPrompt,
} from "./socketCommandHandlers.js";
import { registerDashboardEvents } from "./socketDashboardEvents.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { handleJoinRoom } from "./socketJoinHandler.js";
import {
  handleUserMessage,
  handleUserTyping,
} from "./socketMessageHandlers.js";
import { handleDisconnect } from "./socketPresence.js";

/** Listen for everything a client may send, behind the flood guard. */
export const registerSocketConnectionEvents = (
  context: SocketHandlerContext,
  socket: Socket,
): void => {
  const notifyDrop = createDropNotice((event, payload) =>
    socket.emit(event, payload),
  );
  socket.use(createEventFloodGuard(Date.now, notifyDrop));

  socket.on(SOCKET_EVENTS.JOIN_ROOM, (data: unknown) =>
    handleJoinRoom(context, socket, data),
  );
  // Older clients send no ack callback, and a client can send anything
  socket.on(SOCKET_EVENTS.USER_MESSAGE, (data: unknown, ack) =>
    handleUserMessage(
      context,
      socket,
      data,
      typeof ack === "function" ? ack : undefined,
    ),
  );
  socket.on(SOCKET_EVENTS.USER_TYPING_START, () =>
    handleUserTyping(context, socket, true),
  );
  socket.on(SOCKET_EVENTS.USER_TYPING_STOP, () =>
    handleUserTyping(context, socket, false),
  );
  socket.on(SOCKET_EVENTS.CLEAR_ROOM, () => handleClearRoom(context, socket));
  socket.on(SOCKET_EVENTS.GET_LAST_PROMPT, () =>
    handleGetLastPrompt(context, socket),
  );
  socket.on("disconnect", () => handleDisconnect(context, socket));

  registerDashboardEvents(context, socket);

  socket.on(SOCKET_EVENTS.ERROR, (error: Error) => {
    console.error(`Socket ${socket.id} error:`, error);
  });
};
