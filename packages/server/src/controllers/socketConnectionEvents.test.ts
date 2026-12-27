import { describe, expect, it } from "bun:test";
import type { Socket } from "socket.io";

import type { MetricsService } from "@/services/MetricsService.js";
import { registerSocketConnectionEvents } from "./socketConnectionEvents.js";

const noop = () => undefined;

const registeredEvents = (): string[] => {
  const events: string[] = [];
  const socket = {
    id: "socket-1",
    use: () => socket,
    on: (event: string) => {
      events.push(event);
      return socket;
    },
  } as unknown as Socket;

  registerSocketConnectionEvents({
    socket,
    metricsService: {} as MetricsService,
    getActiveAIParticipants: () => [],
    handlers: {
      joinRoom: noop,
      userMessage: noop,
      userTyping: noop,
      clearRoom: noop,
      getLastPrompt: noop,
      disconnect: noop,
    },
  });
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
