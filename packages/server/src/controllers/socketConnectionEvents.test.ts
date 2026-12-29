import { describe, expect, it } from "bun:test";

import { registerSocketConnectionEvents } from "./socketConnectionEvents.js";
import { makeFakeContext, makeFakeSocket } from "./socketTestUtils.js";

const registeredEvents = (): string[] => {
  const events: string[] = [];
  const socket = makeFakeSocket();
  socket.on = (event: string) => {
    events.push(event);
    return socket;
  };
  registerSocketConnectionEvents(makeFakeContext().context, socket);
  return events;
};

describe("registerSocketConnectionEvents", () => {
  // These had no UI, and wake let any joined user reset a room's AI cap
  // (removed 2026-12-03)
  it("does not listen for the removed admin and topic events", () => {
    const events = registeredEvents();

    for (const removed of [
      "admin-wake-ais",
      "admin-sleep-ais",
      "get-ai-status",
      "get-room-info",
      "change-topic",
    ]) {
      expect(events).not.toContain(removed);
    }
  });

  it("listens for the events the client sends", () => {
    expect(registeredEvents()).toEqual(
      expect.arrayContaining([
        "join-room",
        "user-message",
        "user-typing-start",
        "user-typing-stop",
        "clear-room",
        "get-last-prompt",
        "disconnect",
      ]),
    );
  });
});
