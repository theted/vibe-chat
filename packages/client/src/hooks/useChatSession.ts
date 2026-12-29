/**
 * useChatSession - the chat session as the UI needs it: what the session
 * store holds, plus what the user can do in it (log in and out, move between
 * rooms, send) and what the app does on its own (join with a saved name,
 * rejoin after a drop).
 */

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_ROOM_ID,
  JOIN_REFUSED_FOR_NOW,
  SOCKET_EVENTS,
  normalizeUsername,
} from "@ai-chat/ai-configs";
import {
  AUTH_LOADING_TIMEOUT_MS,
  ERROR_BANNER_DURATION_MS,
  ROOM_SWITCH_OFFLINE_NOTICE,
} from "@/constants/chat";
import { LEGACY_TRANSCRIPT_KEY, STORAGE_KEYS } from "@/constants/storage";
import {
  CONNECTION_STATUS_EVENT,
  listen,
  type ChatSocket,
} from "@/services/SocketService";
import {
  getStorageItem,
  removeStorageItem,
  setStorageItem,
} from "@/utils/storage";
import { createRoomJoiner } from "./session/roomJoiner";
import { selectAIStatus, selectRoomView } from "./session/sessionState";
import { useSessionStore } from "./session/useSessionStore";
import { useMessageDelivery } from "./useMessageDelivery";
import type { ConnectionStatus, ShowToast } from "@/types";

interface UseChatSessionOptions {
  socket: ChatSocket;
  showToast: ShowToast;
}

export const useChatSession = ({
  socket,
  showToast,
}: UseChatSessionOptions) => {
  const [session, store] = useSessionStore(socket);
  const [joiner] = useState(() =>
    createRoomJoiner(socket.emit, store.dispatch),
  );
  const { sendMessage, rejectedDraft, handBackUnconfirmed, forgetMessages } =
    useMessageDelivery({ socket, store, showToast });

  useEffect(() => {
    let errorTimer: ReturnType<typeof setTimeout> | undefined;
    /** Shown above the composer until it times out or the next join. */
    const showError = (message: string) => {
      store.dispatch({ type: "errorShown", message });
      clearTimeout(errorTimer);
      errorTimer = setTimeout(
        () => store.dispatch({ type: "errorExpired" }),
        ERROR_BANNER_DURATION_MS,
      );
    };

    /** An error is a refused join when one is waiting for its answer. */
    const handleError = (data: unknown) => {
      const { message, code } = (data ?? {}) as {
        message?: string;
        code?: string;
      };
      const { isJoinPending, isRejoining } = store.getState();
      if (isJoinPending) {
        const isRetried =
          isRejoining && code === JOIN_REFUSED_FOR_NOW && joiner.retryLater();
        if (isRetried) return;
        store.dispatch({ type: "joinRefused" });
        // A guest now, with no room left to check lost sends against
        if (isRejoining) handBackUnconfirmed();
      }
      if (message) {
        showError(message);
        showToast(message, "error");
      }
    };

    const stopListening = listen(socket, {
      [SOCKET_EVENTS.ERROR]: handleError,
      // A dropped connection ends the wait for a retry: the reconnect joins
      // afresh
      [CONNECTION_STATUS_EVENT]: (status) => {
        if (!(status as ConnectionStatus).connected) joiner.cancelRetry();
      },
    });

    return () => {
      stopListening();
      clearTimeout(errorTimer);
      joiner.cancelRetry();
    };
  }, [socket, store, joiner, handBackUnconfirmed, showToast]);

  useEffect(() => {
    removeStorageItem(LEGACY_TRANSCRIPT_KEY);
    store.dispatch({
      type: "savedUsernameLoaded",
      username: getStorageItem(STORAGE_KEYS.USERNAME),
    });
  }, [store]);

  // Join with the saved name once connected, and rejoin after a dropped
  // connection - into the room the user was in, so a private chat stays
  // private instead of the next message landing in the main room
  const { username, hasSavedUsername, isJoined, isRejoining } = session;
  const isConnected = session.connection.connected;
  const lastRoomId = session.roomInfo.roomId ?? DEFAULT_ROOM_ID;
  useEffect(() => {
    if (
      hasSavedUsername &&
      isConnected &&
      (!isJoined || isRejoining) &&
      username
    ) {
      joiner.join(username, lastRoomId);
    }
  }, [
    hasSavedUsername,
    isConnected,
    isJoined,
    isRejoining,
    joiner,
    lastRoomId,
    username,
  ]);

  // Nothing else clears the overlay when the join never comes back: with a
  // saved username and an unreachable server the app sat on "checking your
  // session" indefinitely, with no error and no way to reach the login form.
  const { isAuthLoading } = session;
  useEffect(() => {
    if (!isAuthLoading) return;
    const timer = setTimeout(
      () => store.dispatch({ type: "authLoadingTimedOut" }),
      AUTH_LOADING_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [isAuthLoading, store]);

  const setUsername = useCallback(
    (name: string) =>
      store.dispatch({ type: "usernameChanged", username: name }),
    [store],
  );

  /**
   * Join the main room under the name in the login form. The join is sent
   * here only: the saved-name flag is set when the server answers
   * ROOM_JOINED, so the auto-join effect above doesn't send a second.
   */
  const logIn = useCallback(() => {
    const name = normalizeUsername(store.getState().username);
    if (!name) return;
    // The name as the server will take it: the user's own messages are told
    // by their sender, and " ada " never matched "ada"
    store.dispatch({ type: "usernameChanged", username: name });
    setStorageItem(STORAGE_KEYS.USERNAME, name);
    joiner.join(name);
  }, [joiner, store]);

  // The server keeps a socket in its room until it disconnects, so logging
  // out reconnects as a guest; otherwise the room's messages kept arriving
  const logOut = useCallback(() => {
    removeStorageItem(STORAGE_KEYS.USERNAME);
    joiner.cancelRetry();
    forgetMessages();
    store.dispatch({ type: "loggedOut" });
    socket.restart();
  }, [forgetMessages, joiner, socket, store]);

  /**
   * Leave the room on screen for another, which empties the view at once.
   * @param carryHistoryFrom a private room whose transcript the new one takes
   */
  const switchRoom = useCallback(
    (roomId: string, carryHistoryFrom?: string) => {
      const { username: name, isJoined, isRejoining } = store.getState();
      if (!isJoined) return;
      // The rejoin goes to the room they were in, so it would undo a switch
      // sent before it
      if (isRejoining) {
        showToast(ROOM_SWITCH_OFFLINE_NOTICE, "warning");
        return;
      }
      joiner.join(name, roomId, { carryHistoryFrom, isRoomSwitch: true });
    },
    [joiner, showToast, store],
  );

  const startTyping = useCallback(
    () => socket.emit(SOCKET_EVENTS.USER_TYPING_START),
    [socket],
  );
  const stopTyping = useCallback(
    () => socket.emit(SOCKET_EVENTS.USER_TYPING_STOP),
    [socket],
  );

  const { messages, participants } = selectRoomView(session);
  return {
    username,
    isJoined,
    isRejoining,
    isAuthLoading,
    connectionStatus: session.connection,
    roomInfo: session.roomInfo,
    messages,
    participants,
    aiParticipants: session.aiParticipants,
    typingUsers: session.typingUsers,
    typingAIs: session.typingAIs,
    aiStatus: selectAIStatus(session),
    error: session.error,
    rejectedDraft,
    sendMessage,
    setUsername,
    logIn,
    logOut,
    switchRoom,
    startTyping,
    stopTyping,
  };
};
