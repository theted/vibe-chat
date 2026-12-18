/**
 * Socket event handler factories - pure functions returning event callbacks
 *
 * Each factory receives the state setters / refs it needs and returns
 * a callback suitable for `socket.on(event, callback)`.
 */

import { DEFAULT_ROOM_ID, isPrivateRoomId } from "@ai-chat/ai-configs";
import { MAX_LOADED_MESSAGES } from "@/constants/chat";
import { normalizeAliasKey, resolveEmoji } from "@/utils/ai";
import type {
  AIStatus,
  Message,
  ConnectionStatus,
  RoomInfo,
  Participant,
  TypingUser,
  TypingAI,
} from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

// Shared option types
type StateSetter<T> = React.Dispatch<React.SetStateAction<T>>;
export type AIStatusByRoom = Record<string, AIStatus>;

// --- AI reply budget ---

/**
 * Files a room's AI status under its room id. Kept per room so a status that
 * arrives while switching rooms can't land on the wrong one.
 */
export const storeAIStatus = (
  setAiStatusByRoom: StateSetter<AIStatusByRoom>,
  status: unknown,
) => {
  const typedStatus = status as Partial<AIStatus> | undefined;
  if (!typedStatus?.roomId || !typedStatus.status) return;
  setAiStatusByRoom((prev) => ({
    ...prev,
    [typedStatus.roomId as string]: typedStatus as AIStatus,
  }));
};

// --- Room guard ---

/**
 * Pass an event on only when it is about the room this client is in. Events
 * for a room just left can still arrive while a switch is under way; payloads
 * without a roomId are let through.
 */
export const forCurrentRoom =
  (
    currentRoomIdRef: React.MutableRefObject<string>,
    handler: (data: unknown) => void,
  ) =>
  (data: unknown) => {
    const roomId = (data as { roomId?: unknown } | null)?.roomId;
    if (typeof roomId === "string" && roomId !== currentRoomIdRef.current) {
      return;
    }
    handler(data);
  };

// --- Connection ---

interface ConnectionState {
  setConnectionStatus: StateSetter<ConnectionStatus>;
  setTypingUsers: StateSetter<TypingUser[]>;
  setTypingAIs: StateSetter<TypingAI[]>;
  isJoinedRef: React.MutableRefObject<boolean>;
  /** Marks a joined user as out of the room until a rejoin lands. */
  setRejoining: (isRejoining: boolean) => void;
}

/**
 * A dropped connection leaves the room server-side, and nobody will send the
 * "stopped typing" events for whoever was typing then, so those go too.
 * The user stays joined here, so the chat stays mounted with its draft,
 * reply and scroll; it is marked as rejoining until the room takes it back.
 * (Dropping to "not joined" showed the guest view and then the full-screen
 * session overlay on every blip, unmounting the chat.)
 */
export const createConnectionStatusHandler =
  (state: ConnectionState) => (status: unknown) => {
    state.setConnectionStatus(status as ConnectionStatus);
    if (!(status as ConnectionStatus).connected) {
      if (state.isJoinedRef.current) state.setRejoining(true);
      state.setTypingUsers([]);
      state.setTypingAIs([]);
    }
  };

// --- Recent / preview messages ---

interface PreviewState {
  setPreviewMessages: StateSetter<Message[]>;
  setPreviewParticipants: StateSetter<Participant[]>;
  setPreviewAiParticipants: StateSetter<AiParticipant[] | null>;
  setAiParticipants: StateSetter<AiParticipant[] | null>;
  setMessages: StateSetter<Message[]>;
  setAiStatusByRoom: StateSetter<AIStatusByRoom>;
  isJoinedRef: React.MutableRefObject<boolean>;
  /** The room this client is in, or is on its way into. */
  currentRoomIdRef: React.MutableRefObject<string>;
}

/** The preview is the main room as guests see it; no other room feeds it. */
const isMainRoom = (roomId?: string) =>
  (roomId ?? DEFAULT_ROOM_ID) === DEFAULT_ROOM_ID;

/**
 * A room's history. It is shown when it belongs to the room this client is
 * in (history arrives asynchronously, so it can be for a room already left),
 * and it refreshes the guest preview only when it is the main room's.
 */
export const createRecentMessagesHandler =
  (state: PreviewState) =>
  (payload: unknown = {}) => {
    const typedPayload = payload as {
      messages?: Message[];
      participants?: Participant[];
      aiParticipants?: AiParticipant[];
      roomId?: string;
      aiStatus?: AIStatus;
    };
    storeAIStatus(state.setAiStatusByRoom, typedPayload.aiStatus);
    const incomingMessages = Array.isArray(typedPayload.messages)
      ? typedPayload.messages
      : [];
    const incomingParticipants = Array.isArray(typedPayload.participants)
      ? typedPayload.participants
      : [];
    const incomingAiParticipants = Array.isArray(typedPayload.aiParticipants)
      ? typedPayload.aiParticipants
      : [];

    state.setAiParticipants(incomingAiParticipants);
    state.setPreviewAiParticipants(incomingAiParticipants);
    if (isMainRoom(typedPayload.roomId)) {
      state.setPreviewMessages(incomingMessages);
      state.setPreviewParticipants(incomingParticipants);
    }

    const isForCurrentView = state.isJoinedRef.current
      ? (typedPayload.roomId ?? DEFAULT_ROOM_ID) ===
        state.currentRoomIdRef.current
      : isMainRoom(typedPayload.roomId);
    if (isForCurrentView) {
      state.setMessages(incomingMessages);
    }
  };

export const createPreviewMessageHandler =
  (state: PreviewState) =>
  (payload: unknown = {}) => {
    const typedPayload = payload as {
      roomId?: string;
      message?: Message;
      participants?: Participant[];
      aiParticipants?: AiParticipant[];
    };
    const message = typedPayload.message;
    // Guests preview the main room only. An older server also pushed private
    // chats here, so anything else is dropped rather than shown.
    if (!message || !isMainRoom(typedPayload.roomId)) return;

    state.setPreviewMessages((prev) => {
      const next = [...prev, message];
      return next.slice(-MAX_LOADED_MESSAGES);
    });

    if (Array.isArray(typedPayload.participants)) {
      state.setPreviewParticipants(typedPayload.participants);
    }
    if (Array.isArray(typedPayload.aiParticipants)) {
      state.setPreviewAiParticipants(typedPayload.aiParticipants);
      if (state.isJoinedRef.current) {
        state.setAiParticipants(typedPayload.aiParticipants);
      }
    }

    if (!state.isJoinedRef.current) {
      state.setMessages((prev) =>
        [...prev, message].slice(-MAX_LOADED_MESSAGES),
      );
    }
  };

// --- Room join ---

interface RoomJoinState {
  setIsJoined: StateSetter<boolean>;
  setTypingUsers: StateSetter<TypingUser[]>;
  setTypingAIs: StateSetter<TypingAI[]>;
  currentRoomIdRef: React.MutableRefObject<string>;
  /** Set while a join-room request is waiting for its answer. */
  isJoinPendingRef: React.MutableRefObject<boolean>;
  /** Set while rejoining the room on screen after a dropped connection. */
  isRejoiningRef: React.MutableRefObject<boolean>;
  setRejoining: (isRejoining: boolean) => void;
  setRoomInfo: StateSetter<RoomInfo>;
  setParticipants: StateSetter<Participant[]>;
  setAiParticipants: StateSetter<AiParticipant[] | null>;
  setError: StateSetter<string | null>;
  setIsAuthLoading: StateSetter<boolean>;
  setHasSavedUsername: StateSetter<boolean>;
  setMessages: StateSetter<Message[]>;
  setAiStatusByRoom: StateSetter<AIStatusByRoom>;
  previewMessagesRef: React.MutableRefObject<Message[]>;
  previewParticipantsRef: React.MutableRefObject<Participant[]>;
  previewAiParticipantsRef: React.MutableRefObject<AiParticipant[] | null>;
}

export const createRoomJoinedHandler =
  (state: RoomJoinState) => (data: unknown) => {
    const typedData = data as RoomInfo & {
      participants?: Participant[];
      aiParticipants?: AiParticipant[];
      aiStatus?: AIStatus;
    };
    storeAIStatus(state.setAiStatusByRoom, typedData.aiStatus);
    const isRejoin = state.isRejoiningRef.current;
    state.setRejoining(false);
    state.isJoinPendingRef.current = false;
    state.currentRoomIdRef.current = typedData.roomId ?? DEFAULT_ROOM_ID;
    state.setIsJoined(true);
    state.setRoomInfo(typedData);
    // Typing indicators belong to the room just left
    state.setTypingUsers([]);
    state.setTypingAIs([]);
    state.setParticipants(typedData.participants || []);
    state.setAiParticipants(
      typedData.aiParticipants ?? state.previewAiParticipantsRef.current,
    );
    state.setError(null);
    state.setIsAuthLoading(false);
    state.setHasSavedUsername(true);
    // The preview transcript belongs to the main room, so a private room
    // starts empty and fills from its own history (RECENT_MESSAGES) instead.
    // A rejoin is back in the room on screen: its transcript stays until
    // that history, sent after every join, replaces it.
    const inheritsPreview =
      !isPrivateRoomId(typedData.roomId) &&
      state.previewMessagesRef.current.length > 0;
    if (!isRejoin) {
      state.setMessages(() =>
        inheritsPreview ? [...state.previewMessagesRef.current] : [],
      );
    }
    if (
      (typedData.participants || []).length === 0 &&
      state.previewParticipantsRef.current.length > 0
    ) {
      state.setParticipants(state.previewParticipantsRef.current);
    }
  };

// --- Typing ---

interface TypingState {
  setTypingUsers: StateSetter<TypingUser[]>;
  setTypingAIs: StateSetter<TypingAI[]>;
  usernameRef: React.MutableRefObject<string>;
}

export const createUserTypingStartHandler =
  (state: TypingState) => (data: unknown) => {
    const typedData = data as {
      username?: string;
      name?: string;
      displayName?: string;
    };
    state.setTypingUsers((prev) => {
      const name = typedData?.username || typedData?.name;
      if (!name) return prev;
      const normalized = name.toLowerCase();
      const isLocal =
        !!state.usernameRef.current &&
        normalized === state.usernameRef.current.toLowerCase();
      const exists = prev.some((user) => user.normalized === normalized);

      if (!exists) {
        return [
          ...prev,
          {
            id: normalized,
            name,
            displayName: typedData.displayName || name,
            normalized,
            type: "user" as const,
            isLocal,
          },
        ];
      }

      if (isLocal) {
        return prev.map((user) =>
          user.normalized === normalized ? { ...user, isLocal: true } : user,
        );
      }

      return prev;
    });
  };

export const createUserTypingStopHandler =
  (state: TypingState) => (data: unknown) => {
    const typedData = data as { username?: string; name?: string };
    const name = typedData?.username || typedData?.name;
    if (!name) return;
    const normalized = name.toLowerCase();

    state.setTypingUsers((prev) =>
      prev.filter((user) => user.normalized !== normalized),
    );
  };

export const createAIGeneratingStartHandler =
  (setTypingAIs: StateSetter<TypingAI[]>) => (data: unknown) => {
    const typedData = data as {
      aiId?: string;
      providerKey?: string;
      modelKey?: string;
      alias?: string;
      displayName?: string;
      aiName?: string;
      emoji?: string;
    };
    setTypingAIs((prev) => {
      const id =
        typedData?.aiId ||
        (typedData?.providerKey && typedData?.modelKey
          ? `${typedData.providerKey}_${typedData.modelKey}`
          : undefined);
      const alias =
        typedData?.alias || typedData?.displayName || typedData?.aiName;
      const displayName = typedData?.displayName || alias || id || "AI";
      const normalized = normalizeAliasKey(alias || displayName || id);

      const exists = prev.some(
        (ai) =>
          (id && ai.id === id) ||
          (normalized && ai.normalizedAlias === normalized),
      );
      if (exists) return prev;

      return [
        ...prev,
        {
          id: id || normalized,
          name: alias || displayName,
          displayName,
          alias: alias || displayName,
          normalizedAlias: normalized,
          type: "ai" as const,
          emoji: typedData?.emoji || resolveEmoji(alias || displayName || ""),
        },
      ];
    });
  };

export const createAIGeneratingStopHandler =
  (setTypingAIs: StateSetter<TypingAI[]>) => (data: unknown) => {
    const typedData = data as {
      aiId?: string;
      providerKey?: string;
      modelKey?: string;
      alias?: string;
      displayName?: string;
      aiName?: string;
    };
    const id =
      typedData?.aiId ||
      (typedData?.providerKey && typedData?.modelKey
        ? `${typedData.providerKey}_${typedData.modelKey}`
        : undefined);
    const normalized = normalizeAliasKey(
      typedData?.alias || typedData?.displayName || typedData?.aiName,
    );
    setTypingAIs((prev) =>
      prev.filter((ai) => {
        if (id && ai.id === id) return false;
        if (normalized && ai.normalizedAlias === normalized) return false;
        return true;
      }),
    );
  };
