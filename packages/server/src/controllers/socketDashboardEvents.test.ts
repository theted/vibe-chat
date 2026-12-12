import { describe, expect, it } from "bun:test";
import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { MetricsService } from "@/services/MetricsService.js";
import { createMetricsHistory } from "@/services/metricsUtils.js";
import { registerDashboardEvents } from "./socketDashboardEvents.js";

/** A socket whose registered listeners can be fired like incoming packets. */
const makeDashboardSocket = () => {
  const listeners = new Map<string, (data?: unknown) => Promise<void>>();
  const sent: { event: string; payload: unknown }[] = [];
  const rooms: string[] = [];
  const socket = {
    id: "socket-1",
    on: (event: string, listener: (data?: unknown) => Promise<void>) =>
      listeners.set(event, listener),
    emit: (event: string, payload: unknown) => sent.push({ event, payload }),
    join: (room: string) => rooms.push(room),
  } as unknown as Socket;
  return {
    socket,
    sent,
    rooms,
    fire: (event: string, data?: unknown) => listeners.get(event)?.(data),
  };
};

const register = (metricsService: Partial<MetricsService>) => {
  const fake = makeDashboardSocket();
  registerDashboardEvents({
    socket: fake.socket,
    metricsService: metricsService as MetricsService,
    getActiveAIParticipants: () => [],
  });
  return fake;
};

describe("dashboard socket events", () => {
  it.each([1e16, 3e14, -5, Number.NaN, "3600000", { $gt: 0 }, null])(
    "answers get-metrics-history with a bounded history for duration %p",
    async (duration) => {
      const { sent, fire } = register({
        getMetricsHistory: (value?: number) => createMetricsHistory([], value),
      });

      await fire(SOCKET_EVENTS.GET_METRICS_HISTORY, { duration });

      const [{ payload }] = sent as [{ payload: unknown[] }];
      expect(payload.length).toBeLessThanOrEqual(12);
    },
  );

  it("survives a metrics service that throws", async () => {
    const { sent, fire } = register({
      getDetailedMetrics: () => {
        throw new Error("store unavailable");
      },
    });

    await fire(SOCKET_EVENTS.GET_METRICS);
    await fire(SOCKET_EVENTS.GET_METRICS_HISTORY, undefined);

    expect(sent).toEqual([]);
  });

  it("subscribes a socket to the dashboard room on join-dashboard", async () => {
    const { sent, rooms, fire } = register({
      getDetailedMetrics: () => ({ totalMessages: 0 }) as never,
    });

    await fire(SOCKET_EVENTS.JOIN_DASHBOARD);

    expect(rooms).toEqual(["dashboard"]);
    expect(sent.map(({ event }) => event)).toEqual([
      SOCKET_EVENTS.METRICS_UPDATE,
      SOCKET_EVENTS.AI_PARTICIPANTS,
    ]);
  });
});
