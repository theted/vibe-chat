/**
 * useSocketEvents Hook - Connects socket events to React state
 *
 * Event handler factories live in socketEventHandlers.ts; this hook
 * wires them to the component state and socket lifecycle.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_ROOM_ID, SOCKET_EVENTS } from "@ai-chat/ai-configs";
import {
  ERROR_BANNER_DURATION_MS,
  MAX_LOADED_MESSAGES,
} from "@/constants/chat";
import { CONNECTION_STATUS_EVENT } from "@/services/SocketService";
import {
  createConnectionStatusHandler,
  createRecentMessagesHandler,
  createPreviewMessageHandler,
  createRoomJoinedHandler,
  createUserTypingStartHandler,
  createUserTypingStopHandler,
  createAIGeneratingStartHandler,
  createAIGeneratingStopHandler,
  forCurrentRoom,
  storeAIStatus,
  type AIStatusByRoom,
} from "./socketEventHandlers";
import type {
  Message,
  ConnectionStatus,
  RoomInfo,
  Participant,
  RejectedDraft,
  TypingUser,
  TypingAI,
} from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

type StateSetter<T> = React.Dispatch<React.SetStateAction<T>>;
type ShowToast = (message: string, type?: string) => void;

// The server's error code for a message refused by the rate limit
const RATE_LIMITED_CODE = "RATE_LIMITED";

export interface JoinRoomOptions {
  /** Private room being left for this one; its transcript seeds an empty room */
  carryHistoryFrom?: string;
}

interface UseSocketEventsOptions {
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  off: (event: string, handler: (...args: unknown[]) => void) => void;
  emit: (event: string, data?: unknown) => void;

  // State setters
  setConnectionStatus: StateSetter<ConnectionStatus>;
  setIsJoined: StateSetter<boolean>;
  setRoomInfo: StateSetter<RoomInfo>;
  setParticipants: StateSetter<Participant[]>;
  setAiParticipants: StateSetter<AiParticipant[] | null>;
  setMessages: StateSetter<Message[]>;
  setTypingUsers: StateSetter<TypingUser[]>;
  setTypingAIs: StateSetter<TypingAI[]>;
  setAiStatusByRoom: StateSetter<AIStatusByRoom>;
  setIsHistoryLoading: StateSetter<boolean>;
  setError: StateSetter<string | null>;
  setIsAuthLoading: StateSetter<boolean>;
  setHasSavedUsername: StateSetter<boolean>;

  // Preview state
  setPreviewMessages: StateSetter<Message[]>;
  setPreviewParticipants: StateSetter<Participant[]>;
  setPreviewAiParticipants: StateSetter<AiParticipant[] | null>;

  // Refs
  isJoinedRef: React.MutableRefObject<boolean>;
  previewMessagesRef: React.MutableRefObject<Message[]>;
  previewParticipantsRef: React.MutableRefObject<Participant[]>;
  previewAiParticipantsRef: React.MutableRefObject<AiParticipant[] | null>;
  usernameRef: React.MutableRefObject<string>;

  showToast: ShowToast;
}

/**
 * Registers all socket event listeners and returns convenience callbacks.
 */
export const useSocketEvents = (opts: UseSocketEventsOptions) => {
  const {
    on,
    off,
    emit,
    setConnectionStatus,
    setIsJoined,
    setRoomInfo,
    setParticipants,
    setAiParticipants,
    setMessages,
    setTypingUsers,
    setTypingAIs,
    setAiStatusByRoom,
    setIsHistoryLoading,
    setError,
    setIsAuthLoading,
    setHasSavedUsername,
    setPreviewMessages,
    setPreviewParticipants,
    setPreviewAiParticipants,
    isJoinedRef,
    previewMessagesRef,
    previewParticipantsRef,
    previewAiParticipantsRef,
    usernameRef,
    showToast,
  } = opts;

  /** The room this client is in, or is on its way into. */
  const currentRoomIdRef = useRef<string>(DEFAULT_ROOM_ID);
  const isJoinPendingRef = useRef(false);
  // The composer clears on send, so a message the server refuses for the
  // rate limit is handed back from here
  const lastSentRef = useRef<string | null>(null);
  const [rejectedDraft, setRejectedDraft] = useState<RejectedDraft | null>(
    null,
  );
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const connectionHandler = createConnectionStatusHandler({
      setConnectionStatus,
      setIsJoined,
      setTypingUsers,
      setTypingAIs,
    });

    const previewState = {
      setPreviewMessages,
      setPreviewParticipants,
      setPreviewAiParticipants,
      setAiParticipants,
      setMessages,
      setAiStatusByRoom,
      setIsHistoryLoading,
      isJoinedRef,
      currentRoomIdRef,
    };

    const roomJoinState = {
      setIsJoined,
      setTypingUsers,
      setTypingAIs,
      currentRoomIdRef,
      isJoinPendingRef,
      setRoomInfo,
      setParticipants,
      setAiParticipants,
      setError,
      setIsAuthLoading,
      setHasSavedUsername,
      setMessages,
      setAiStatusByRoom,
      setIsHistoryLoading,
      previewMessagesRef,
      previewParticipantsRef,
      previewAiParticipantsRef,
    };

    const typingState = { setTypingUsers, setTypingAIs, usernameRef };

    const inRoom = (handler: (data: unknown) => void) =>
      forCurrentRoom(currentRoomIdRef, handler);

    /** Shown above the composer until it times out or the next join. */
    const showError = (message: string) => {
      setError(message);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
      errorTimerRef.current = setTimeout(() => {
        setError(null);
        errorTimerRef.current = null;
      }, ERROR_BANNER_DURATION_MS);
    };

    const handlers: Record<string, (...args: unknown[]) => void> = {
      [CONNECTION_STATUS_EVENT]: connectionHandler,
      [SOCKET_EVENTS.RECENT_MESSAGES]:
        createRecentMessagesHandler(previewState),
      [SOCKET_EVENTS.PREVIEW_MESSAGE]:
        createPreviewMessageHandler(previewState),
      [SOCKET_EVENTS.ROOM_JOINED]: createRoomJoinedHandler(roomJoinState),
      [SOCKET_EVENTS.NEW_MESSAGE]: inRoom((data: unknown) => {
        const message = data as Message;
        setMessages((prev) => [...prev, message].slice(-MAX_LOADED_MESSAGES));
      }),
      // The server pushes the roster when a model drops out (failed health
      // check), so the sidebar stops offering it
      [SOCKET_EVENTS.AI_PARTICIPANTS]: (data: unknown) => {
        if (!Array.isArray(data)) return;
        setAiParticipants(data as AiParticipant[]);
        setPreviewAiParticipants(data as AiParticipant[]);
      },
      [SOCKET_EVENTS.USER_JOINED]: (data: unknown) => {
        const typedData = data as { username?: string };
        if (typedData?.username) {
          setParticipants((prev) => {
            if (prev.some((p) => p.username === typedData.username))
              return prev;
            return [
              ...prev,
              { username: typedData.username, joinedAt: Date.now() },
            ];
          });
        }
      },
      [SOCKET_EVENTS.USER_LEFT]: (data: unknown) => {
        const typedData = data as { username?: string };
        if (typedData?.username) {
          setParticipants((prev) =>
            prev.filter((p) => p.username !== typedData.username),
          );
          setTypingUsers((prev) =>
            prev.filter((u) => u.name !== typedData.username),
          );
        }
      },
      [SOCKET_EVENTS.USER_TYPING_START]: inRoom(
        createUserTypingStartHandler(typingState),
      ),
      // Stops are never filtered: a stale indicator is worse than a no-op
      [SOCKET_EVENTS.USER_TYPING_STOP]:
        createUserTypingStopHandler(typingState),
      [SOCKET_EVENTS.AI_GENERATING_START]: inRoom(
        createAIGeneratingStartHandler(setTypingAIs),
      ),
      [SOCKET_EVENTS.AI_GENERATING_STOP]:
        createAIGeneratingStopHandler(setTypingAIs),
      // Shown by AIStatusNotice above the composer, for as long as it holds
      [SOCKET_EVENTS.AI_STATUS_CHANGED]: (data: unknown) =>
        storeAIStatus(setAiStatusByRoom, data),
      [SOCKET_EVENTS.ERROR]: (data: unknown) => {
        // A refused join ends the wait for it. Without a room to show, the
        // saved name stops auto-joining: otherwise every change to the name
        // field re-sent the join that had just failed.
        if (isJoinPendingRef.current) {
          isJoinPendingRef.current = false;
          setIsAuthLoading(false);
          if (!isJoinedRef.current) setHasSavedUsername(false);
        }
        const typedData = data as { message?: string; code?: string };
        if (typedData?.code === RATE_LIMITED_CODE && lastSentRef.current) {
          const content = lastSentRef.current;
          lastSentRef.current = null;
          setRejectedDraft({ content, rejectedAt: Date.now() });
        }
        if (typedData?.message) {
          showError(typedData.message);
          showToast(typedData.message, "error");
        }
      },
    };

    Object.entries(handlers).forEach(([event, handler]) => {
      on(event, handler);
    });

    return () => {
      Object.entries(handlers).forEach(([event, handler]) => {
        off(event, handler);
      });
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, [on, off]);

  // --- Outbound helpers ---

  const sendMessage = useCallback(
    (content: string, replyToMessageId?: string) => {
      lastSentRef.current = content;
      emit(SOCKET_EVENTS.USER_MESSAGE, { content, replyToMessageId });
    },
    [emit],
  );

  /**
   * Ask to join a room. Only a first join (or a rejoin after a dropped
   * connection) covers the app with the loading overlay: switching rooms
   * while joined keeps the chat on screen, with its draft and scroll.
   */
  const joinRoom = useCallback(
    (
      username: string,
      roomId = DEFAULT_ROOM_ID,
      { carryHistoryFrom }: JoinRoomOptions = {},
    ) => {
      isJoinPendingRef.current = true;
      currentRoomIdRef.current = roomId;
      if (!isJoinedRef.current) setIsAuthLoading(true);
      emit(SOCKET_EVENTS.JOIN_ROOM, {
        username,
        roomId,
        ...(carryHistoryFrom ? { carryHistoryFrom } : {}),
      });
    },
    [emit, isJoinedRef, setIsAuthLoading],
  );

  const startTyping = useCallback(
    () => emit(SOCKET_EVENTS.USER_TYPING_START),
    [emit],
  );
  const stopTyping = useCallback(
    () => emit(SOCKET_EVENTS.USER_TYPING_STOP),
    [emit],
  );

  return {
    sendMessage,
    joinRoom,
    startTyping,
    stopTyping,
    rejectedDraft,
  };
};
