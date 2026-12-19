/**
 * useSocket Hook - React hook for Socket.IO integration
 *
 * Listeners added through one hook instance are removed when it unmounts.
 * Several listeners may share an event: each is tracked on its own.
 */

import { useEffect, useCallback, useRef } from "react";
import socketService from "@/services/SocketService.ts";

type EventCallback = (...args: unknown[]) => void;

/** Whether the shared socket is connected right now (for initial state). */
export const isSocketConnected = (): boolean => socketService.isConnected();

export const useSocket = (serverUrl: string) => {
  const listenersRef = useRef<Map<string, Set<EventCallback>>>(new Map());

  useEffect(() => {
    socketService.connect(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    const listeners = listenersRef.current;
    return () => {
      for (const [event, callbacks] of listeners) {
        callbacks.forEach((callback) => socketService.off(event, callback));
      }
      listeners.clear();
    };
  }, []);

  const on = useCallback((event: string, callback: EventCallback) => {
    const listeners = listenersRef.current;
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)?.add(callback);
    socketService.on(event, callback);
  }, []);

  const off = useCallback((event: string, callback: EventCallback) => {
    listenersRef.current.get(event)?.delete(callback);
    socketService.off(event, callback);
  }, []);

  const emit = useCallback((event: string, data?: unknown) => {
    socketService.emit(event, data);
  }, []);

  const emitWithAck = useCallback(
    (event: string, data: unknown, timeoutMs: number) =>
      socketService.emitWithAck(event, data, timeoutMs),
    [],
  );

  const restart = useCallback(() => socketService.restart(), []);

  return { on, off, emit, emitWithAck, restart };
};
