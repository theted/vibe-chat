/**
 * The store behind the chat session: the reducer's state, held outside
 * React.
 *
 * Socket handlers and timers act on the session the moment an event
 * arrives, often right after the event before it changed that session
 * (ROOM_JOINED, then the room's history, in one tick). React state is only
 * as fresh as the last render, which is why this used to be a dozen refs
 * kept in step with their state by hand. Here dispatch applies the action at
 * once and getState returns the result; components follow through
 * useSyncExternalStore.
 */

import { useEffect, useState, useSyncExternalStore } from "react";
import { isSocketConnected } from "@/hooks/useSocket";
import { listen, type ChatSocket } from "@/services/SocketService";
import {
  SERVER_EVENTS,
  sessionReducer,
  type SessionAction,
} from "./sessionReducer";
import { createInitialSession, type SessionState } from "./sessionState";

export interface SessionStore {
  getState: () => SessionState;
  dispatch: (action: SessionAction) => void;
  subscribe: (listener: () => void) => () => void;
}

const createSessionStore = (): SessionStore => {
  let state = createInitialSession(isSocketConnected());
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch: (action) => {
      const next = sessionReducer(state, action);
      if (next === state) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

/**
 * One session per mounted app, following the socket's events: its current
 * state, and the store itself.
 */
export const useSessionStore = (
  socket: ChatSocket,
): [SessionState, SessionStore] => {
  const [store] = useState(createSessionStore);
  const state = useSyncExternalStore(store.subscribe, store.getState);

  useEffect(
    () =>
      listen(
        socket,
        Object.fromEntries(
          SERVER_EVENTS.map((event) => [
            event,
            (payload: unknown) =>
              store.dispatch({ type: "serverEvent", event, payload }),
          ]),
        ),
      ),
    [socket, store],
  );

  return [state, store];
};
