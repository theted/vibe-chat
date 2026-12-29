/**
 * What the server's presence events do to the session: who is in the room,
 * which models the server has loaded, and who is typing. Each entry is a
 * pure function from the session and the event's payload to the next
 * session.
 */

import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { normalizeAliasKey, resolveEmoji } from "@/utils/ai";
import type { AiParticipant } from "@/config/aiParticipants";
import type { TypingAI, TypingUser } from "@/types";
import {
  isForAnotherRoom,
  type EventReducers,
  type SessionState,
} from "./sessionState";

interface UserTypingPayload {
  username?: string;
  name?: string;
  displayName?: string;
}

/** How the server names a model that is writing; any subset may be sent. */
interface AIGeneratingPayload {
  aiId?: string;
  providerKey?: string;
  modelKey?: string;
  alias?: string;
  displayName?: string;
  aiName?: string;
  emoji?: string;
}

const addTypingUser = (
  typingUsers: TypingUser[],
  { username, name: fallbackName, displayName }: UserTypingPayload,
  localUsername: string,
): TypingUser[] => {
  const name = username || fallbackName;
  if (!name) return typingUsers;
  const normalized = name.toLowerCase();
  const isLocal = !!localUsername && normalized === localUsername.toLowerCase();

  if (!typingUsers.some((user) => user.normalized === normalized)) {
    return [
      ...typingUsers,
      {
        id: normalized,
        name,
        displayName: displayName || name,
        normalized,
        type: "user",
        isLocal,
      },
    ];
  }
  return isLocal
    ? typingUsers.map((user) =>
        user.normalized === normalized ? { ...user, isLocal: true } : user,
      )
    : typingUsers;
};

const removeTypingUser = (
  typingUsers: TypingUser[],
  { username, name }: UserTypingPayload,
): TypingUser[] => {
  const normalized = (username || name)?.toLowerCase();
  return normalized
    ? typingUsers.filter((user) => user.normalized !== normalized)
    : typingUsers;
};

const getAIId = ({ aiId, providerKey, modelKey }: AIGeneratingPayload) =>
  aiId || (providerKey && modelKey ? `${providerKey}_${modelKey}` : undefined);

const getAIAlias = ({ alias, displayName, aiName }: AIGeneratingPayload) =>
  alias || displayName || aiName;

/** A start and its stop may name the model differently: by id, or by alias. */
const isSameAI = (ai: TypingAI, id: string | undefined, alias: string) =>
  Boolean((id && ai.id === id) || (alias && ai.normalizedAlias === alias));

const addTypingAI = (
  typingAIs: TypingAI[],
  payload: AIGeneratingPayload,
): TypingAI[] => {
  const id = getAIId(payload);
  const alias = getAIAlias(payload);
  const displayName = payload.displayName || alias || id || "AI";
  const name = alias || displayName;
  const normalizedAlias = normalizeAliasKey(name);
  if (typingAIs.some((ai) => isSameAI(ai, id, normalizedAlias))) {
    return typingAIs;
  }
  return [
    ...typingAIs,
    {
      id: id || normalizedAlias,
      name,
      displayName,
      alias: name,
      normalizedAlias,
      type: "ai",
      emoji: payload.emoji || resolveEmoji(name),
    },
  ];
};

const removeTypingAI = (
  typingAIs: TypingAI[],
  payload: AIGeneratingPayload,
): TypingAI[] => {
  const id = getAIId(payload);
  const normalizedAlias = normalizeAliasKey(getAIAlias(payload));
  return typingAIs.filter((ai) => !isSameAI(ai, id, normalizedAlias));
};

/** Payloads as the server sends them; any field may be missing. */
interface PresenceEventPayloads {
  [SOCKET_EVENTS.AI_PARTICIPANTS]: AiParticipant[];
  [SOCKET_EVENTS.USER_JOINED]: { username?: string };
  [SOCKET_EVENTS.USER_LEFT]: { username?: string };
  [SOCKET_EVENTS.USER_TYPING_START]: UserTypingPayload;
  [SOCKET_EVENTS.USER_TYPING_STOP]: UserTypingPayload;
  [SOCKET_EVENTS.AI_GENERATING_START]: AIGeneratingPayload;
  [SOCKET_EVENTS.AI_GENERATING_STOP]: AIGeneratingPayload;
}

const withParticipants = (
  state: SessionState,
  participants: SessionState["room"]["participants"],
): SessionState => ({ ...state, room: { ...state.room, participants } });

export const PRESENCE_EVENT_REDUCERS: EventReducers<PresenceEventPayloads> = {
  // The server pushes the roster when a model drops out (failed health
  // check), so the sidebar stops offering it
  [SOCKET_EVENTS.AI_PARTICIPANTS]: (state, aiParticipants) =>
    Array.isArray(aiParticipants) ? { ...state, aiParticipants } : state,

  [SOCKET_EVENTS.USER_JOINED]: (state, { username }) => {
    const { participants } = state.room;
    const isNew =
      username && !participants.some((person) => person.username === username);
    return isNew
      ? withParticipants(state, [...participants, { username }])
      : state;
  },

  [SOCKET_EVENTS.USER_LEFT]: (state, { username }) =>
    username
      ? {
          ...withParticipants(
            state,
            state.room.participants.filter(
              (person) => person.username !== username,
            ),
          ),
          typingUsers: state.typingUsers.filter(
            (user) => user.name !== username,
          ),
        }
      : state,

  // Typing in a room just left can still arrive while a switch is under
  // way. Stops are never filtered: a stale indicator is worse than a no-op
  [SOCKET_EVENTS.USER_TYPING_START]: (state, payload) =>
    isForAnotherRoom(state, payload)
      ? state
      : {
          ...state,
          typingUsers: addTypingUser(
            state.typingUsers,
            payload,
            state.username,
          ),
        },

  [SOCKET_EVENTS.USER_TYPING_STOP]: (state, payload) => ({
    ...state,
    typingUsers: removeTypingUser(state.typingUsers, payload),
  }),

  [SOCKET_EVENTS.AI_GENERATING_START]: (state, payload) =>
    isForAnotherRoom(state, payload)
      ? state
      : { ...state, typingAIs: addTypingAI(state.typingAIs, payload) },

  [SOCKET_EVENTS.AI_GENERATING_STOP]: (state, payload) => ({
    ...state,
    typingAIs: removeTypingAI(state.typingAIs, payload),
  }),
};
