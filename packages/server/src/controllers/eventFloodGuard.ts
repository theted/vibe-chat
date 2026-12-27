/**
 * Caps how fast one socket may send events of any kind. Events past the limit
 * in a window are dropped.
 */

import { JOIN_REFUSED_FOR_NOW, SOCKET_EVENTS } from "@ai-chat/ai-configs";

import {
  SOCKET_EVENT_LIMIT,
  SOCKET_EVENT_WINDOW_MS,
} from "@/config/serverConfig.js";

type Packet = unknown[];
type Next = (error?: Error) => void;

const TOO_FAST_MESSAGE =
  "You're sending too fast. Wait a few seconds and try again.";

/**
 * Tell the sender about a dropped event they are waiting to see the result of.
 * The rest, typing among them, are dropped quietly.
 */
export const createDropNotice =
  (emit: (event: string, payload: unknown) => void) =>
  (event: unknown): void => {
    if (event === SOCKET_EVENTS.JOIN_ROOM) {
      emit(SOCKET_EVENTS.ERROR, {
        message: TOO_FAST_MESSAGE,
        code: JOIN_REFUSED_FOR_NOW,
      });
    } else if (event === SOCKET_EVENTS.USER_MESSAGE) {
      emit(SOCKET_EVENTS.ERROR, { message: TOO_FAST_MESSAGE });
    }
  };

/**
 * A Socket.IO packet middleware: events over the limit are dropped, and one
 * that expects an ack hears that it was not accepted.
 */
export const createEventFloodGuard = (
  now: () => number = Date.now,
  onDrop: (event: unknown) => void = () => {},
) => {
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
    onDrop(packet[0]);
    const ack = packet[packet.length - 1];
    if (typeof ack === "function") ack({ ok: false, code: "TOO_MANY_EVENTS" });
  };
};
