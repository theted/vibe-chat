import express, { type Router } from "express";
import { describe, it, expect } from "bun:test";
import type { AddressInfo } from "node:net";
import { createApiRouter, createHealthRouter } from "./index.js";
import type { SocketController } from "@/controllers/SocketController.js";
import type { MetricsService } from "@/services/MetricsService.js";

/** GET `path` from a throwaway server running just this router. */
const get = async (router: Router, path: string) => {
  const app = express().use(router);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const { port } = server.address() as AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`);
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const apiRouter = (
  socketController?: object,
  metricsService?: object,
): Router =>
  createApiRouter({
    getSocketController: () => socketController as SocketController | undefined,
    getMetricsService: () => metricsService as MetricsService | undefined,
  });

describe("health routes", () => {
  it("serves health checks", async () => {
    const { status, body } = await get(createHealthRouter(), "/health");

    expect(status).toBe(200);
    expect(body.status).toBe("ok");
    expect(typeof body.timestamp).toBe("number");
    expect(typeof body.uptime).toBe("number");
  });

  it("reports ok on detailed health when no dependency is down", async () => {
    const router = createHealthRouter({
      checks: {
        redis: async () => ({ status: "up", latencyMs: 1 }),
        chroma: async () => ({ status: "disabled" }),
      },
    });

    const { status, body } = await get(router, "/health/detailed");

    expect(status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.checks).toEqual({
      redis: { status: "up", latencyMs: 1 },
      chroma: { status: "disabled" },
    });
  });

  it("answers 503 on detailed health when a dependency is down", async () => {
    const router = createHealthRouter({
      checks: {
        redis: async () => ({ status: "up", latencyMs: 1 }),
        chroma: async () => ({ status: "down", error: "unreachable" }),
      },
    });

    const { status, body } = await get(router, "/health/detailed");

    expect(status).toBe(503);
    expect(body.status).toBe("unhealthy");
    expect(body.checks.chroma).toEqual({
      status: "down",
      error: "unreachable",
    });
  });

  it("counts a check that throws as down", async () => {
    const router = createHealthRouter({
      checks: {
        redis: async () => {
          throw new Error("boom");
        },
      },
    });

    const { status, body } = await get(router, "/health/detailed");

    expect(status).toBe(503);
    expect(body.checks.redis).toEqual({
      status: "down",
      error: "check failed",
    });
  });
});

describe("API routes", () => {
  it("returns stats and rooms from the socket controller", async () => {
    const stats = { activeRooms: 2, activeUsers: 4 };
    const rooms = [{ id: "lobby", name: "Lobby" }];
    const router = apiRouter({
      getStats: () => stats,
      roomManager: { getRoomList: () => rooms },
    });

    expect(await get(router, "/api/stats")).toEqual({
      status: 200,
      body: stats,
    });
    expect(await get(router, "/api/rooms")).toEqual({
      status: 200,
      body: rooms,
    });
  });

  it("returns metrics and history from the metrics service", async () => {
    const metrics = { activeConnections: 1 };
    const history = [{ timestamp: 1, activeConnections: 2 }];
    const router = apiRouter(undefined, {
      getDetailedMetrics: () => metrics,
      getMetricsHistory: (duration?: number) => {
        expect(duration).toBe(60);
        return history;
      },
    });

    expect(await get(router, "/api/metrics")).toEqual({
      status: 200,
      body: metrics,
    });
    expect(await get(router, "/api/metrics/history?duration=60")).toEqual({
      status: 200,
      body: history,
    });
  });

  it.each([
    ["/api/stats", "Socket controller not ready"],
    ["/api/rooms", "Socket controller not ready"],
    ["/api/metrics", "Metrics service not ready"],
    ["/api/metrics/history", "Metrics service not ready"],
  ])("answers 503 on %s before startup finishes", async (path, error) => {
    expect(await get(apiRouter(), path)).toEqual({
      status: 503,
      body: { error },
    });
  });

  it.each([
    ["/api/stats", "Failed to get stats"],
    ["/api/rooms", "Failed to get rooms"],
    ["/api/metrics", "Failed to get metrics"],
    ["/api/metrics/history", "Failed to get metrics history"],
  ])("answers 500 on %s when reading throws", async (path, error) => {
    // Empty services: every read calls a method that isn't there
    expect(await get(apiRouter({}, {}), path)).toEqual({
      status: 500,
      body: { error },
    });
  });
});
