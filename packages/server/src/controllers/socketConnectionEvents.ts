import type { Socket } from "socket.io";
import { SOCKET_EVENTS, type UserMessageAck } from "@ai-chat/ai-configs";

import type { MetricsService } from "@/services/MetricsService.js";
import type { ActiveAIParticipant, UserMessagePayload } from "@/types.js";
import { createDropNotice, createEventFloodGuard } from "./eventFloodGuard.js";
import { registerDashboardEvents } from "./socketDashboardEvents.js";

type SocketConnectionEventHandlers = {
  joinRoom: (data: unknown) => void;
  userMessage: (
    data: UserMessagePayload,
    ack?: (result: UserMessageAck) => void,
  ) => void;
  userTyping: (isTyping: boolean) => void;
  clearRoom: () => void;
  getLastPrompt: () => void;
  disconnect: () => void;
};

type SocketConnectionEventsOptions = {
  socket: Socket;
  metricsService: MetricsService;
  getActiveAIParticipants: () => ActiveAIParticipant[];
  handlers: SocketConnectionEventHandlers;
};

export const registerSocketConnectionEvents = ({
  socket,
  metricsService,
  getActiveAIParticipants,
  handlers,
}: SocketConnectionEventsOptions): void => {
  const notifyDrop = createDropNotice((event, payload) =>
    socket.emit(event, payload),
  );
  socket.use(createEventFloodGuard(Date.now, notifyDrop));
  socket.on(SOCKET_EVENTS.JOIN_ROOM, handlers.joinRoom);
  // Older clients send no ack callback, and a client can send anything
  socket.on(SOCKET_EVENTS.USER_MESSAGE, (data: UserMessagePayload, ack) =>
    handlers.userMessage(data, typeof ack === "function" ? ack : undefined),
  );
  socket.on(SOCKET_EVENTS.USER_TYPING_START, () => handlers.userTyping(true));
  socket.on(SOCKET_EVENTS.USER_TYPING_STOP, () => handlers.userTyping(false));
  socket.on(SOCKET_EVENTS.CLEAR_ROOM, () => handlers.clearRoom());
  socket.on(SOCKET_EVENTS.GET_LAST_PROMPT, () => handlers.getLastPrompt());
  socket.on("disconnect", () => handlers.disconnect());

  registerDashboardEvents({
    socket,
    metricsService,
    getActiveAIParticipants,
  });

  socket.on(SOCKET_EVENTS.ERROR, (error: Error) => {
    console.error(`Socket ${socket.id} error:`, error);
  });
};
