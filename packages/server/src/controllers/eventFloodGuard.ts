/**
 * Caps how fast one socket may send events of any kind. Events past the limit
 * in a window are dropped.
 */

import {
  SOCKET_EVENT_LIMIT,
  SOCKET_EVENT_WINDOW_MS,
} from "@/config/serverConfig.js";

type Packet = unknown[];
type Next = (error?: Error) => void;

/**
 * A Socket.IO packet middleware: events over the limit are dropped, and one
 * that expects an ack hears that it was not accepted.
 */
export const createEventFloodGuard = (now: () => number = Date.now) => {
  let windowStart = now();
  let count = 0;

  return (packet: Packet, next: Next): void => {
    const time = now();
    if (time - windowStart >= SOCKET_EVENT_WINDOW_MS) {
      windowStart = time;
      count = 0;
    }
    count += 1;
    if (count <= SOCKET_EVENT_LIMIT) {
      next();
      return;
    }
    const ack = packet[packet.length - 1];
    if (typeof ack === "function") ack({ ok: false, code: "TOO_MANY_EVENTS" });
  };
};
