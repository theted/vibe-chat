import { describe, expect, it, vi } from "vitest";
import socketService, {
  CONNECTION_STATUS_EVENT,
  listen,
} from "./SocketService";

type Listener = (...args: unknown[]) => void;

/** Stands in for the Socket.IO socket: `raise` plays the server's part. */
const wire = vi.hoisted(() => {
  const listeners = new Map<string, Set<Listener>>();
  return {
    on: (event: string, listener: Listener) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)?.add(listener);
    },
    off: (event: string, listener: Listener) =>
      listeners.get(event)?.delete(listener),
    raise: (event: string, ...args: unknown[]) =>
      [...(listeners.get(event) ?? [])].forEach((listener) =>
        listener(...args),
      ),
  };
});

vi.mock("socket.io-client", () => ({ io: () => wire }));

describe("listen", () => {
  it("hears the server and the connection until told to stop", () => {
    const onMessage = vi.fn();
    const onStatus = vi.fn();
    // Subscribed before the socket exists, as the app's first render does
    const stopListening = listen(socketService, {
      "new-message": onMessage,
      [CONNECTION_STATUS_EVENT]: onStatus,
    });
    socketService.connect("http://test");

    wire.raise("new-message", { id: "1" });
    wire.raise("disconnect", "transport close");

    expect(onMessage).toHaveBeenCalledWith({ id: "1" });
    expect(onStatus).toHaveBeenCalledWith({
      connected: false,
      reason: "transport close",
    });

    stopListening();
    wire.raise("new-message", { id: "2" });
    wire.raise("disconnect", "transport close");

    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenCalledTimes(1);
  });
});
