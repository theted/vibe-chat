import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { DASHBOARD_ROOM_ID } from "@/config/serverConfig.js";
import type { MetricsService } from "@/services/MetricsService.js";
import { createMetricsHistory } from "@/services/metricsUtils.js";
import { registerDashboardEvents } from "./socketDashboardEvents.js";
import { makeFakeContext, makeFakeSocket, stub } from "./socketTestUtils.js";

const register = (
  metricsService: Parameters<typeof stub<MetricsService>>[0],
) => {
  const socket = makeFakeSocket();
  registerDashboardEvents(
    {
      ...makeFakeContext().context,
      metricsService: stub<MetricsService>(metricsService),
    },
    socket,
  );
  return socket;
};

describe("dashboard socket events", () => {
  it.each([1e16, 3e14, -5, Number.NaN, "3600000", { $gt: 0 }, null])(
    "answers get-metrics-history with a bounded history for duration %p",
    async (duration) => {
      const { sent, receive } = register({
        getMetricsHistory: (value?: number) => createMetricsHistory([], value),
      });

      await receive(SOCKET_EVENTS.GET_METRICS_HISTORY, { duration });

      expect(sent).toHaveLength(1);
      expect((sent[0].payload as unknown[]).length).toBeLessThanOrEqual(12);
    },
  );

  it("survives a metrics service that throws", async () => {
    const { sent, receive } = register({
      getDetailedMetrics: () => {
        throw new Error("store unavailable");
      },
    });

    await receive(SOCKET_EVENTS.GET_METRICS);
    await receive(SOCKET_EVENTS.GET_METRICS_HISTORY, undefined);

    expect(sent).toEqual([]);
  });

  it("subscribes a socket to the dashboard room on join-dashboard", async () => {
    const { sent, rooms, receive } = register({
      getDetailedMetrics: () => ({ totalMessages: 0 }),
    });

    await receive(SOCKET_EVENTS.JOIN_DASHBOARD);

    expect(rooms.has(DASHBOARD_ROOM_ID)).toBe(true);
    expect(sent.map(({ event }) => event)).toEqual([
      SOCKET_EVENTS.METRICS_UPDATE,
      SOCKET_EVENTS.AI_PARTICIPANTS,
    ]);
  });
});
