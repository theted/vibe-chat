/**
 * useSocketEvents Hook - Connects socket events to React state
 *
 * Event handler factories live in socketEventHandlers.ts; this hook
 * wires them to the component state and socket lifecycle.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_ROOM_ID,
  JOIN_REFUSED_FOR_NOW,
  SOCKET_EVENTS,
} from "@ai-chat/ai-configs";
import {
  ERROR_BANNER_DURATION_MS,
  MAX_LOADED_MESSAGES,
  REJOIN_RETRY_DELAYS_MS,
} from "@/constants/chat";
import { CONNECTION_STATUS_EVENT } from "@/services/SocketService";
import { useMessageDelivery } from "./useMessageDelivery";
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

export interface JoinRoomOptions {
  /** Private room being left for this one; its transcript seeds an empty room */
  carryHistoryFrom?: string;
}

interface UseSocketEventsOptions {
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  off: (event: string, handler: (...args: unknown[]) => void) => void;
  emit: (event: string, data?: unknown) => void;
  emitWithAck: (
    event: string,
    data: unknown,
    timeoutMs: number,
  ) => Promise<unknown>;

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
    emitWithAck,
    setConnectionStatus,
    setIsJoined,
    setRoomInfo,
    setParticipants,
    setAiParticipants,
    setMessages,
    setTypingUsers,
    setTypingAIs,
    setAiStatusByRoom,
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
  const joinRequestRef = useRef<Record<string, string>>({});
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelRetry = useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = null;
  }, []);
  const sendJoin = useCallback(() => {
    isJoinPendingRef.current = true;
    emit(SOCKET_EVENTS.JOIN_ROOM, joinRequestRef.current);
  }, [emit]);
  // The composer clears on send, so a message that didn't post (refused,
  // or lost with the connection) is handed back from here
  const [rejectedDraft, setRejectedDraft] = useState<RejectedDraft | null>(
    null,
  );
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Joined, but out of the room since the connection dropped: the chat stays
  // on screen, and sending waits until the rejoin lands
  const [isRejoining, setIsRejoining] = useState(false);
  const isRejoiningRef = useRef(false);
  const setRejoining = useCallback((value: boolean) => {
    isRejoiningRef.current = value;
    setIsRejoining(value);
  }, []);

  // Several messages can come back in one go (a rejoin whose history holds
  // none of them), and React keeps only the last state set in a batch, so
  // hand-backs in the same tick share a stamp and are joined
  const handBackStampRef = useRef<number | null>(null);
  const lastHandBackStampRef = useRef(0);
  const handBackDraft = useCallback((content: string) => {
    let stamp = handBackStampRef.current;
    if (stamp === null) {
      stamp = Math.max(Date.now(), lastHandBackStampRef.current + 1);
      lastHandBackStampRef.current = stamp;
      handBackStampRef.current = stamp;
      queueMicrotask(() => {
        handBackStampRef.current = null;
      });
    }
    const rejectedAt = stamp;
    setRejectedDraft((previous) =>
      previous?.rejectedAt === rejectedAt
        ? { content: `${previous.content}\n${content}`, rejectedAt }
        : { content, rejectedAt },
    );
  }, []);
  const {
    sendMessage,
    confirmDelivery,
    reconcileDelivery,
    handBackUnconfirmed,
  } = useMessageDelivery({
    emitWithAck,
    usernameRef,
    isRejoiningRef,
    onUndelivered: handBackDraft,
    showToast,
  });

  useEffect(() => {
    const applyConnectionStatus = createConnectionStatusHandler({
      setConnectionStatus,
      setTypingUsers,
      setTypingAIs,
      isJoinedRef,
      setRejoining,
    });
    // A dropped connection ends the wait: the reconnect joins afresh
    const connectionHandler = (status: unknown) => {
      if (!(status as ConnectionStatus).connected) cancelRetry();
      applyConnectionStatus(status);
    };

    const previewState = {
      setPreviewMessages,
      setPreviewParticipants,
      setPreviewAiParticipants,
      setAiParticipants,
      setMessages,
      setAiStatusByRoom,
      isJoinedRef,
      currentRoomIdRef,
    };

    const roomJoinState = {
      setIsJoined,
      setTypingUsers,
      setTypingAIs,
      currentRoomIdRef,
      isJoinPendingRef,
      isRejoiningRef,
      setRejoining,
      setRoomInfo,
      setParticipants,
      setAiParticipants,
      setError,
      setIsAuthLoading,
      setHasSavedUsername,
      setMessages,
      setAiStatusByRoom,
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

    const recentMessagesHandler = createRecentMessagesHandler(previewState);

    const handlers: Record<string, (...args: unknown[]) => void> = {
      [CONNECTION_STATUS_EVENT]: connectionHandler,
      [SOCKET_EVENTS.RECENT_MESSAGES]: (payload: unknown) => {
        recentMessagesHandler(payload);
        // The history sent after a join settles sends whose ack was lost.
        // Not the guest preview a reconnect gets before the rejoin lands.
        const { roomId, messages } = (payload ?? {}) as {
          roomId?: string;
          messages?: Message[];
        };
        if (
          Array.isArray(messages) &&
          !isRejoiningRef.current &&
          (roomId ?? DEFAULT_ROOM_ID) === currentRoomIdRef.current
        ) {
          reconcileDelivery(messages);
        }
      },
      [SOCKET_EVENTS.PREVIEW_MESSAGE]:
        createPreviewMessageHandler(previewState),
      [SOCKET_EVENTS.ROOM_JOINED]: createRoomJoinedHandler(roomJoinState),
      [SOCKET_EVENTS.NEW_MESSAGE]: inRoom((data: unknown) => {
        const message = data as Message;
        confirmDelivery(message);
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
        // A refused rejoin leaves the user a guest, with the chat (and its
        // draft) still on screen, instead of waiting to rejoin forever.
        const typedData = data as { message?: string; code?: string };
        if (isJoinPendingRef.current) {
          isJoinPendingRef.current = false;
          const retryDelay =
            isRejoiningRef.current && typedData?.code === JOIN_REFUSED_FOR_NOW
              ? REJOIN_RETRY_DELAYS_MS[retryCountRef.current]
              : undefined;
          if (retryDelay !== undefined) {
            retryCountRef.current += 1;
            retryTimerRef.current = setTimeout(sendJoin, retryDelay);
            return;
          }
          setIsAuthLoading(false);
          if (isRejoiningRef.current) {
            setRejoining(false);
            setIsJoined(false);
            setHasSavedUsername(false);
            handBackUnconfirmed();
          } else if (!isJoinedRef.current) {
            setHasSavedUsername(false);
          }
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
      cancelRetry();
    };
  }, [on, off]);

  // --- Outbound helpers ---

  /** Logging out ends the session, a pending rejoin with it. */
  const cancelRejoin = useCallback(() => {
    cancelRetry();
    setRejoining(false);
  }, [cancelRetry, setRejoining]);

  /**
   * Ask to join a room. Only a first join covers the app with the loading
   * overlay: switching rooms, or rejoining after a dropped connection, keeps
   * the chat on screen, with its draft and scroll.
   */
  const joinRoom = useCallback(
    (
      username: string,
      roomId = DEFAULT_ROOM_ID,
      { carryHistoryFrom }: JoinRoomOptions = {},
    ) => {
      cancelRetry();
      retryCountRef.current = 0;
      currentRoomIdRef.current = roomId;
      if (!isJoinedRef.current) setIsAuthLoading(true);
      joinRequestRef.current = {
        username,
        roomId,
        ...(carryHistoryFrom ? { carryHistoryFrom } : {}),
      };
      sendJoin();
    },
    [cancelRetry, sendJoin, isJoinedRef, setIsAuthLoading],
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
    isRejoining,
    cancelRejoin,
  };
};
