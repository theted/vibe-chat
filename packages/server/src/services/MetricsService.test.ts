import { afterEach, describe, expect, it } from "bun:test";
import type { Server } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { MetricsService } from "./MetricsService.js";

type Emit = { rooms: string | null; event: string; payload: unknown };

const makeIo = () => {
  const emits: Emit[] = [];
  const io = {
    emit: (event: string, payload: unknown) =>
      emits.push({ rooms: null, event, payload }),
    to: (rooms: string) => ({
      emit: (event: string, payload: unknown) =>
        emits.push({ rooms, event, payload }),
    }),
  } as unknown as Server;
  return { io, emits };
};

describe("MetricsService", () => {
  let service: MetricsService | null = null;
  const realNow = Date.now;

  afterEach(() => {
    service?.stop();
    Date.now = realNow;
  });

  it("sends metrics to the dashboard room only, once per change", () => {
    const { io, emits } = makeIo();
    service = new MetricsService(io);
    // Past the broadcast throttle that starts at construction
    Date.now = () => realNow() + 60_000;

    service.recordUserMessage("default", "Ada", {});

    expect(emits.map(({ rooms, event }) => [rooms, event])).toEqual([
      ["dashboard", SOCKET_EVENTS.METRICS_UPDATE],
    ]);
    expect(emits[0].payload).toMatchObject({
      totalUserMessages: 1,
      totalMessages: 1,
    });
  });

  it("reports only the buckets it can actually count", () => {
    const { io } = makeIo();
    service = new MetricsService(io);
    service.recordUserMessage("default", "Ada", {});
    service.recordAIMessage("default", "claude", {});

    const detailed = service.getDetailedMetrics();

    expect(detailed.hourly).toEqual({
      aiMessages: 1,
      userMessages: 1,
      totalMessages: 2,
    });
    expect(detailed).not.toHaveProperty("daily");
  });

  it("never sends a provider's raw error text to the public dashboard", () => {
    const { io, emits } = makeIo();
    service = new MetricsService(io);
    Date.now = () => realNow() + 60_000;

    service.recordAIError({
      providerKey: "openai",
      modelKey: "gpt-4o",
      errorMessage: "401 Incorrect API key provided: sk-proj-secret",
    });

    const detailed = service.getDetailedMetrics();
    const pushed = emits.at(-1)?.payload;

    expect(detailed.errorLogs).toEqual([
      expect.objectContaining({ kind: "auth" }),
    ]);
    expect(detailed.providerModelStats?.[0]).toMatchObject({ errors: 1 });
    for (const payload of [detailed, pushed]) {
      expect(JSON.stringify(payload)).not.toContain("sk-proj-secret");
      expect(JSON.stringify(payload)).not.toContain("Incorrect API key");
    }
  });
});
