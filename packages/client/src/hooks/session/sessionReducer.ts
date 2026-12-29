/**
 * The session reducer: the server's events (roomEvents.ts and
 * presenceEvents.ts) and what the user and the app's own timers do. Pure, so
 * every transition can be tested without a socket or a component.
 */

import { DEFAULT_ROOM_ID } from "@ai-chat/ai-configs";
import { PRESENCE_EVENT_REDUCERS } from "./presenceEvents";
import { ROOM_EVENT_REDUCERS } from "./roomEvents";
import { INITIAL_ROOM_INFO, type SessionState } from "./sessionState";

const SERVER_EVENT_REDUCERS = {
  ...ROOM_EVENT_REDUCERS,
  ...PRESENCE_EVENT_REDUCERS,
};

export type ServerEvent = keyof typeof SERVER_EVENT_REDUCERS;

/** Every event the session follows; useChatSession subscribes to each. */
export const SERVER_EVENTS = Object.keys(
  SERVER_EVENT_REDUCERS,
) as ServerEvent[];

export type SessionAction =
  | { type: "serverEvent"; event: ServerEvent; payload: unknown }
  /** What localStorage held on load: the name of an earlier visit, or none. */
  | { type: "savedUsernameLoaded"; username: string | null }
  | { type: "usernameChanged"; username: string }
  | { type: "authLoadingTimedOut" }
  /** A join-room request goes out; a room switch also empties the view. */
  | { type: "joinRequested"; roomId: string; isRoomSwitch?: boolean }
  /** The join was refused for now and will be asked again in a while. */
  | { type: "joinPostponed" }
  | { type: "joinRefused" }
  | { type: "loggedOut" }
  | { type: "errorShown"; message: string }
  | { type: "errorExpired" };

const NO_TYPING = { typingUsers: [], typingAIs: [] };

/** Back in the room a switch was leaving, with the transcript it had. */
const undoRoomSwitch = (state: SessionState): SessionState => ({
  ...state,
  room: {
    ...state.room,
    messages: state.messagesBeforeSwitch ?? state.room.messages,
  },
  messagesBeforeSwitch: null,
});

const joinRequested = (
  state: SessionState,
  roomId: string,
  isRoomSwitch: boolean,
): SessionState => ({
  // Any other join is for the room the user was last let into, so it ends a
  // switch the connection dropped on
  ...(isRoomSwitch ? state : undoRoomSwitch(state)),
  currentRoomId: roomId,
  joinUsername: state.username,
  isJoinPending: true,
  // Only a first join covers the app with the loading overlay: switching
  // rooms, or rejoining after a dropped connection, keeps the chat on
  // screen, with its draft and scroll
  isAuthLoading: state.isJoined ? state.isAuthLoading : true,
  // Switching rooms must not carry the previous room's transcript across.
  // The preview goes too: it is what the main room would start from
  ...(isRoomSwitch && {
    room: { ...state.room, messages: [] },
    messagesBeforeSwitch: state.messagesBeforeSwitch ?? state.room.messages,
    preview: { ...state.preview, messages: [] },
    ...NO_TYPING,
  }),
});

/**
 * No longer in a room. A guest reads the main room, so nothing of the room
 * they were in stays: not its name, not its private-chat cast.
 */
const asGuest = (state: SessionState): SessionState => ({
  ...state,
  ...NO_TYPING,
  hasSavedUsername: false,
  isAuthLoading: false,
  isJoined: false,
  isRejoining: false,
  messagesBeforeSwitch: null,
  currentRoomId: DEFAULT_ROOM_ID,
  roomInfo: INITIAL_ROOM_INFO,
});

/**
 * A refused join ends the wait for it. Without a room to show, the saved
 * name stops auto-joining: otherwise every change to the name field re-sent
 * the join that had just failed. A refused rejoin leaves the user a guest,
 * with the chat (and its draft) still on screen, instead of waiting to
 * rejoin forever. A refused room switch leaves them in the room they meant
 * to leave, so that is the room to listen to, and show, again.
 */
const joinRefused = (state: SessionState): SessionState => {
  const isStillJoined = state.isJoined && !state.isRejoining;
  const next = isStillJoined
    ? {
        ...undoRoomSwitch(state),
        currentRoomId: state.roomInfo.roomId ?? DEFAULT_ROOM_ID,
      }
    : asGuest(state);
  return { ...next, isJoinPending: false, isAuthLoading: false };
};

/**
 * The payload is trusted to be what the server sends for that event; a
 * missing one counts as empty.
 */
const applyServerEvent = (
  state: SessionState,
  event: ServerEvent,
  payload: unknown,
): SessionState => {
  const reduce = SERVER_EVENT_REDUCERS[event] as (
    state: SessionState,
    payload: unknown,
  ) => SessionState;
  return reduce(state, payload ?? {});
};

export const sessionReducer = (
  state: SessionState,
  action: SessionAction,
): SessionState => {
  switch (action.type) {
    case "serverEvent":
      return applyServerEvent(state, action.event, action.payload);
    case "savedUsernameLoaded":
      return action.username
        ? { ...state, username: action.username, hasSavedUsername: true }
        : { ...state, isAuthLoading: false };
    case "usernameChanged":
      return {
        ...state,
        username: action.username,
        // A guest editing the name joins by submitting it. Left on, the
        // saved-name join went out under whatever was typed so far
        hasSavedUsername: state.isJoined && state.hasSavedUsername,
      };
    case "authLoadingTimedOut":
      return { ...state, isAuthLoading: false };
    case "joinRequested":
      return joinRequested(state, action.roomId, action.isRoomSwitch ?? false);
    case "joinPostponed":
      return { ...state, isJoinPending: false };
    case "joinRefused":
      return joinRefused(state);
    case "loggedOut":
      return { ...asGuest(state), username: "", error: null };
    case "errorShown":
      return { ...state, error: action.message };
    case "errorExpired":
      return { ...state, error: null };
  }
};
