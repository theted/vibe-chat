/**
 * Builders for session reducer tests: server events as actions, and a few
 * sessions to start from.
 */

import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import {
  sessionReducer,
  type ServerEvent,
  type SessionAction,
} from "@/hooks/session/sessionReducer";
import {
  createInitialSession,
  selectRoomView,
  type SessionState,
} from "@/hooks/session/sessionState";
import { CONNECTION_STATUS_EVENT } from "@/services/SocketService";
import type { AiParticipant } from "@/config/aiParticipants";
import type { Message } from "@/types";

export const PRIVATE_ROOM = "private:ada:MODEL";
export const AI: AiParticipant = {
  id: "MODEL",
  name: "Model",
  alias: "model",
  provider: "Lab",
  status: "active",
  emoji: "🤖",
};

export const server = (
  event: ServerEvent,
  payload?: unknown,
): SessionAction => ({
  type: "serverEvent",
  event,
  payload,
});
export const after = (state: SessionState, ...actions: SessionAction[]) =>
  actions.reduce(sessionReducer, state);

const message = (content: string, roomId?: string): Message => ({
  id: content,
  content,
  sender: "someone",
  senderType: "user",
  timestamp: 1,
  roomId,
});
export const history = (roomId: string | undefined, ...contents: string[]) =>
  server(SOCKET_EVENTS.RECENT_MESSAGES, {
    roomId,
    messages: contents.map((content) => message(content, roomId)),
  });
export const live = (content: string, roomId?: string) =>
  server(SOCKET_EVENTS.NEW_MESSAGE, message(content, roomId));
export const preview = (content: string, roomId = "default") =>
  server(SOCKET_EVENTS.PREVIEW_MESSAGE, {
    roomId,
    message: message(content, roomId),
  });
export const roomJoined = (roomId = "default", extra: object = {}) =>
  server(SOCKET_EVENTS.ROOM_JOINED, { roomId, topic: "t", ...extra });
export const connection = (connected: boolean) =>
  server(CONNECTION_STATUS_EVENT, { connected });
export const shown = (state: SessionState) =>
  selectRoomView(state).messages.map(({ content }) => content);

/** Connected, with the saved-name check done and nobody logged in. */
export const guest = after(createInitialSession(true), {
  type: "savedUsernameLoaded",
  username: null,
});
const joinedAs = (username: string, roomId = "default") =>
  after(
    guest,
    { type: "usernameChanged", username },
    { type: "joinRequested", roomId },
    roomJoined(roomId),
  );
export const ada = joinedAs("ada");
export const adaInPrivate = after(
  joinedAs("ada", PRIVATE_ROOM),
  history(PRIVATE_ROOM, "private words"),
);
