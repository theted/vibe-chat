/**
 * What the server's room events do to the session: the connection, joins,
 * and the transcripts of the joined room and the guest preview. Each entry
 * is a pure function from the session and the event's payload to the next
 * session.
 */

import {
  DEFAULT_ROOM_ID,
  SOCKET_EVENTS,
  isPrivateRoomId,
  type RoomClearedPayload,
} from "@ai-chat/ai-configs";
import { MAX_LOADED_MESSAGES } from "@/constants/chat";
import { CONNECTION_STATUS_EVENT } from "@/services/SocketService";
import type { AiParticipant } from "@ai-chat/ai-configs";
import type {
  AIStatus,
  ConnectionStatus,
  Message,
  Participant,
  RoomInfo,
} from "@/types";
import {
  isForAnotherRoom,
  isHistoryOfCurrentRoom,
  isRoomBeingLeft,
  type EventReducers,
  type SessionState,
} from "./sessionState";

/** A room's state as the server sends it along with joins and histories. */
interface RoomSnapshot {
  roomId?: string;
  participants?: Participant[];
  aiParticipants?: AiParticipant[];
  aiStatus?: Partial<AIStatus>;
}

/** Payloads as the server sends them; any field may be missing. */
interface RoomEventPayloads {
  [CONNECTION_STATUS_EVENT]: ConnectionStatus;
  [SOCKET_EVENTS.RECENT_MESSAGES]: RoomSnapshot & { messages?: Message[] };
  [SOCKET_EVENTS.PREVIEW_MESSAGE]: RoomSnapshot & { message?: Message };
  [SOCKET_EVENTS.ROOM_JOINED]: RoomSnapshot & RoomInfo;
  [SOCKET_EVENTS.NEW_MESSAGE]: Message;
  [SOCKET_EVENTS.ROOM_CLEARED]: RoomClearedPayload;
  [SOCKET_EVENTS.AI_STATUS_CHANGED]: Partial<AIStatus>;
}

/** The preview is the main room as guests see it; no other room feeds it. */
const isMainRoom = (roomId?: string) =>
  (roomId ?? DEFAULT_ROOM_ID) === DEFAULT_ROOM_ID;

const asList = <Item>(value: Item[] | undefined): Item[] =>
  Array.isArray(value) ? value : [];

const appendMessage = (messages: Message[], message: Message): Message[] =>
  [...messages, message].slice(-MAX_LOADED_MESSAGES);

const withRoomMessages = (
  state: SessionState,
  messages: Message[],
): SessionState => ({ ...state, room: { ...state.room, messages } });

/**
 * Change the transcript of the room an event is about: the current one, or
 * the one a switch is leaving, which comes back if the switch is refused.
 */
const updateMessagesOf = (
  state: SessionState,
  roomId: string | undefined,
  update: (messages: Message[]) => Message[],
): SessionState => {
  if (!isForAnotherRoom(state, { roomId })) {
    return withRoomMessages(state, update(state.room.messages));
  }
  return isRoomBeingLeft(state, roomId)
    ? {
        ...state,
        messagesBeforeSwitch: update(state.messagesBeforeSwitch ?? []),
      }
    : state;
};

const withAIStatus = (
  state: SessionState,
  status: Partial<AIStatus> | undefined,
): SessionState =>
  status?.roomId && status.status
    ? {
        ...state,
        aiStatusByRoom: {
          ...state.aiStatusByRoom,
          [status.roomId]: status as AIStatus,
        },
      }
    : state;

/** The line left in an emptied room, so people see why it's empty. */
const clearedNotice = ({ by, timestamp }: RoomClearedPayload): Message => ({
  id: `room-cleared-${timestamp}`,
  sender: "System",
  senderType: "system",
  content: `${by} cleared the chat`,
  timestamp,
});

export const ROOM_EVENT_REDUCERS: EventReducers<RoomEventPayloads> = {
  /**
   * A dropped connection leaves the room server-side, and nobody will send
   * the "stopped typing" events for whoever was typing then, so those go
   * too. The user stays joined here, so the chat stays mounted with its
   * draft, reply and scroll; it is marked as rejoining until the room takes
   * it back. (Dropping to "not joined" showed the guest view and then the
   * full-screen session overlay on every blip, unmounting the chat.)
   */
  [CONNECTION_STATUS_EVENT]: (state, connection) =>
    connection.connected
      ? { ...state, connection }
      : {
          ...state,
          connection,
          isRejoining: state.isJoined || state.isRejoining,
          typingUsers: [],
          typingAIs: [],
        },

  /**
   * A room's history. It is shown when it belongs to the room this client
   * is in (history arrives asynchronously, so it can be for a room already
   * left), and it refreshes the guest preview only when it is the main
   * room's.
   */
  [SOCKET_EVENTS.RECENT_MESSAGES]: (state, payload) => {
    const messages = asList(payload.messages);
    const next = {
      ...withAIStatus(state, payload.aiStatus),
      aiParticipants: asList(payload.aiParticipants),
      preview: isMainRoom(payload.roomId)
        ? { messages, participants: asList(payload.participants) }
        : state.preview,
    };
    return state.isJoined && isHistoryOfCurrentRoom(state, payload.roomId)
      ? withRoomMessages(next, messages)
      : next;
  },

  [SOCKET_EVENTS.PREVIEW_MESSAGE]: (state, payload) => {
    const { message, participants, aiParticipants } = payload;
    // Guests preview the main room only. An older server also pushed private
    // chats here, so anything else is dropped rather than shown.
    if (!message || !isMainRoom(payload.roomId)) return state;
    return {
      ...state,
      preview: {
        messages: appendMessage(state.preview.messages, message),
        participants: Array.isArray(participants)
          ? participants
          : state.preview.participants,
      },
      aiParticipants: Array.isArray(aiParticipants)
        ? aiParticipants
        : state.aiParticipants,
    };
  },

  [SOCKET_EVENTS.ROOM_JOINED]: (state, payload) => {
    const { roomId, topic, privateAiIds, participants } = payload;
    // A rejoin is back in the room on screen: its transcript stays until the
    // history sent after every join replaces it. A first join carries over
    // what the guest was reading. That is the main room, so a private room
    // starts empty and fills from its own history.
    const messages = state.isRejoining
      ? state.room.messages
      : isPrivateRoomId(roomId)
        ? []
        : state.preview.messages;
    return {
      ...withAIStatus(state, payload.aiStatus),
      // The form may have been edited while the join was under way
      username: state.joinUsername || state.username,
      isJoined: true,
      isRejoining: false,
      isJoinPending: false,
      messagesBeforeSwitch: null,
      isAuthLoading: false,
      hasSavedUsername: true,
      currentRoomId: roomId ?? DEFAULT_ROOM_ID,
      roomInfo: { topic, roomId, privateAiIds },
      room: {
        messages,
        participants: participants?.length
          ? participants
          : state.preview.participants,
      },
      aiParticipants: payload.aiParticipants ?? state.aiParticipants,
      // Typing indicators belong to the room just left
      typingUsers: [],
      typingAIs: [],
      error: null,
    };
  },

  [SOCKET_EVENTS.NEW_MESSAGE]: (state, message) =>
    updateMessagesOf(state, message.roomId, (messages) =>
      appendMessage(messages, message),
    ),

  // A private chat hears about the main room too while its rejoin waits: the
  // server counts the socket as a guest until then
  [SOCKET_EVENTS.ROOM_CLEARED]: (state, payload) => {
    const next =
      payload.roomId === DEFAULT_ROOM_ID
        ? { ...state, preview: { ...state.preview, messages: [] } }
        : state;
    return state.isJoined
      ? updateMessagesOf(next, payload.roomId, () => [clearedNotice(payload)])
      : next;
  },

  // Shown by AIStatusNotice above the composer, for as long as it holds
  [SOCKET_EVENTS.AI_STATUS_CHANGED]: withAIStatus,
};
