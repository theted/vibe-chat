/**
 * Socket Service - the one Socket.IO connection the app shares, plus a small
 * internal event channel ("connection-status") for React state.
 *
 * Server-event listeners may be registered before connect(): they are kept
 * and attached once the socket exists, so a component that subscribes early
 * doesn't silently miss events.
 */

import { io, type Socket } from "socket.io-client";
import { SERVER_URL } from "@/constants/chat.ts";

type EventCallback = (...args: unknown[]) => void;

/** Events raised by this service itself, never sent by the server. */
export const CONNECTION_STATUS_EVENT = "connection-status";
const INTERNAL_EVENTS = new Set([CONNECTION_STATUS_EVENT]);

// Reconnect for as long as the tab is open: a deploy can take longer than a
// handful of attempts, and giving up left every open tab dead until reload
const RECONNECTION_DELAY_MS = 1_000;
const RECONNECTION_DELAY_MAX_MS = 10_000;
const CONNECT_TIMEOUT_MS = 20_000;

/** emitWithAck sent nothing: the socket was not connected. */
export class SocketOfflineError extends Error {
  constructor(event: string) {
    super(`Not connected, ${event} not sent`);
    this.name = "SocketOfflineError";
  }
}

class SocketService {
  private socket: Socket | null = null;
  /** Server events, by name; attached to the socket whenever it exists. */
  private serverListeners = new Map<string, Set<EventCallback>>();
  private internalListeners = new Map<string, Set<EventCallback>>();

  connect(serverUrl: string = SERVER_URL): Socket {
    if (this.socket) {
      return this.socket;
    }

    const socket = io(serverUrl, {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: RECONNECTION_DELAY_MS,
      reconnectionDelayMax: RECONNECTION_DELAY_MAX_MS,
      timeout: CONNECT_TIMEOUT_MS,
    });
    this.socket = socket;

    socket.on("connect", () => {
      this.emitInternal(CONNECTION_STATUS_EVENT, {
        connected: true,
        socketId: socket.id,
      });
    });
    socket.on("disconnect", (reason) => {
      this.emitInternal(CONNECTION_STATUS_EVENT, { connected: false, reason });
    });
    socket.on("connect_error", (error) => {
      console.error("🔌 Connection error:", error);
    });

    for (const [event, callbacks] of this.serverListeners) {
      callbacks.forEach((callback) => socket.on(event, callback));
    }
    return socket;
  }

  on(event: string, callback: EventCallback): void {
    const listeners = INTERNAL_EVENTS.has(event)
      ? this.internalListeners
      : this.serverListeners;
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)?.add(callback);

    if (!INTERNAL_EVENTS.has(event)) {
      this.socket?.on(event, callback);
    }
  }

  off(event: string, callback: EventCallback): void {
    this.internalListeners.get(event)?.delete(callback);
    this.serverListeners.get(event)?.delete(callback);
    this.socket?.off(event, callback);
  }

  emit(event: string, data?: unknown): void {
    this.socket?.emit(event, data);
  }

  /**
   * Emit and wait for the server's acknowledgement. Rejects at once while
   * offline, sending nothing: Socket.IO would otherwise buffer the event and
   * flush it after reconnecting, to a new server-side socket that has not
   * rejoined a room yet. Also rejects when no answer comes within timeoutMs.
   */
  emitWithAck(
    event: string,
    data: unknown,
    timeoutMs: number,
  ): Promise<unknown> {
    const socket = this.socket;
    if (!socket?.connected) {
      return Promise.reject(new SocketOfflineError(event));
    }
    return socket.timeout(timeoutMs).emitWithAck(event, data);
  }

  /**
   * Drop the connection and open a fresh one, keeping every listener. The
   * server forgets the old socket (its room, its typing state) and treats
   * the new one as a guest - what logging out has to mean server-side.
   */
  restart(): void {
    this.socket?.disconnect().connect();
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  private emitInternal(event: string, data?: unknown): void {
    this.internalListeners.get(event)?.forEach((callback) => {
      try {
        callback(data);
      } catch (error) {
        console.error(`Error in event callback for ${event}:`, error);
      }
    });
  }
}

/** What the app does with the shared socket (see hooks/useSocket). */
export type ChatSocket = Pick<
  SocketService,
  "on" | "off" | "emit" | "emitWithAck" | "restart"
>;

/**
 * Add a handler per event; the function returned takes them all off again.
 * Made for effects: `useEffect(() => listen(socket, {...}), [socket])`.
 */
export const listen = (
  socket: Pick<ChatSocket, "on" | "off">,
  handlers: Record<string, (payload: unknown) => void>,
): (() => void) => {
  const entries = Object.entries(handlers);
  // Called on the socket, not pulled off it: the service itself is a
  // ChatSocket too, and its methods need their `this`
  entries.forEach(([event, handler]) => socket.on(event, handler));
  return () =>
    entries.forEach(([event, handler]) => socket.off(event, handler));
};

// Singleton instance
const socketService = new SocketService();
export default socketService;
