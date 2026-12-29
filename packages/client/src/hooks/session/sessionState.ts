/**
 * The chat session: who the user is, which room they are in, and what that
 * room and the guest preview hold. One object, changed only by the reducer
 * (sessionReducer.ts), so a socket event sees every earlier event's effect.
 */

import { DEFAULT_ROOM_ID } from "@ai-chat/ai-configs";
import type { AiParticipant } from "@ai-chat/ai-configs";
import type {
  AIStatus,
  ConnectionStatus,
  Message,
  Participant,
  RoomInfo,
  TypingAI,
  TypingUser,
} from "@/types";

/** A transcript and the people reading it. */
interface RoomView {
  messages: Message[];
  participants: Participant[];
}

export interface SessionState {
  connection: ConnectionStatus;
  /** The login form's text; the user's name once joined. */
  username: string;
  /** The name the last join-room request was sent under. */
  joinUsername: string;
  /**
   * There is a name to join with as soon as the socket connects: saved by an
   * earlier visit, or taken by the server in this one. Not one a guest is
   * still typing.
   */
  hasSavedUsername: boolean;
  /** The "checking your session" overlay covers the app. */
  isAuthLoading: boolean;
  isJoined: boolean;
  /**
   * Joined, but out of the room since the connection dropped: the chat stays
   * on screen, and sending waits until the rejoin lands.
   */
  isRejoining: boolean;
  /** A join-room request is waiting for its answer. */
  isJoinPending: boolean;
  /** The room this client is in, or is on its way into. */
  currentRoomId: string;
  /** The room the server last let this client into. */
  roomInfo: RoomInfo;
  /** The joined room. */
  room: RoomView;
  /**
   * The transcript of the room being left, while a switch to another waits
   * for its answer; null otherwise. Kept because a refused switch leaves the
   * user in that room.
   */
  messagesBeforeSwitch: Message[] | null;
  /** The main room as guests see it; no other room feeds it. */
  preview: RoomView;
  /**
   * The models the server has loaded, the same list for every room. null
   * (not []) until the server sends one: an empty list is a real answer ("no
   * models are loaded") and must not fall back to the bundled catalogue, or
   * the UI invents models that cannot reply.
   */
  aiParticipants: AiParticipant[] | null;
  typingUsers: TypingUser[];
  typingAIs: TypingAI[];
  /**
   * Each room's AI reply budget. Kept per room so a status that arrives
   * while switching rooms can't land on the wrong one.
   */
  aiStatusByRoom: Record<string, AIStatus>;
  /** Shown above the composer until it times out or the next join. */
  error: string | null;
}

export const INITIAL_ROOM_INFO: RoomInfo = { topic: "General discussion" };

const EMPTY_ROOM: RoomView = { messages: [], participants: [] };

/**
 * @param isConnected the shared socket's state: coming back from the
 *   dashboard it is already connected, and no "connect" event will say so
 */
export const createInitialSession = (isConnected: boolean): SessionState => ({
  connection: { connected: isConnected },
  username: "",
  joinUsername: "",
  hasSavedUsername: false,
  isAuthLoading: true,
  isJoined: false,
  isRejoining: false,
  isJoinPending: false,
  currentRoomId: DEFAULT_ROOM_ID,
  roomInfo: INITIAL_ROOM_INFO,
  room: EMPTY_ROOM,
  messagesBeforeSwitch: null,
  preview: EMPTY_ROOM,
  aiParticipants: null,
  typingUsers: [],
  typingAIs: [],
  aiStatusByRoom: {},
  error: null,
});

/** What is on screen: the joined room, or the main room's preview. */
export const selectRoomView = (state: SessionState): RoomView =>
  state.isJoined ? state.room : state.preview;

/** The AI reply budget of the room on screen, once the server reported it. */
export const selectAIStatus = (state: SessionState): AIStatus | undefined =>
  state.aiStatusByRoom[
    (state.isJoined && state.roomInfo.roomId) || DEFAULT_ROOM_ID
  ];

/**
 * Whether an event is about a room other than the one this client is in.
 * Events for a room just left can still arrive while a switch is under way;
 * payloads without a roomId are let through.
 */
export const isForAnotherRoom = (
  state: SessionState,
  payload: unknown,
): boolean => {
  const roomId = (payload as { roomId?: unknown } | null)?.roomId;
  return typeof roomId === "string" && roomId !== state.currentRoomId;
};

/** Whether a room is the one a switch under way is leaving. */
export const isRoomBeingLeft = (
  state: SessionState,
  roomId: string | undefined,
): boolean =>
  state.messagesBeforeSwitch !== null &&
  roomId === (state.roomInfo.roomId ?? DEFAULT_ROOM_ID);

/**
 * Whether a history is the current room's. Stricter than isForAnotherRoom:
 * one without a roomId is the main room's.
 */
export const isHistoryOfCurrentRoom = (
  state: SessionState,
  roomId: string | undefined,
): boolean => (roomId ?? DEFAULT_ROOM_ID) === state.currentRoomId;

/** Server events, each with what it does to the session given its payload. */
export type EventReducers<Payloads> = {
  [Event in keyof Payloads]: (
    state: SessionState,
    payload: Payloads[Event],
  ) => SessionState;
};
