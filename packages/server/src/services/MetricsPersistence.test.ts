// Pins the Redis format: production data written by earlier releases must load
import { afterEach, describe, expect, it } from "bun:test";
import type { Server } from "socket.io";

import { stub } from "@/controllers/socketTestUtils.js";

import { MetricsService } from "./MetricsService.js";
import type { RedisClient } from "./RedisClient.js";

const KEYS = {
  metrics: "metrics-service:metrics",
  history: "metrics-service:history",
  providerStats: "metrics-service:provider-stats",
  errorLogs: "metrics-service:error-logs",
} as const;

const io = stub<Server>({ to: () => ({ emit: () => undefined }) });

const makeRedis = (initial: Record<string, unknown>) => {
  const values = new Map(
    Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]),
  );
  const client = {
    get: async (key: string) => values.get(key) ?? null,
    set: async (key: string, value: string) => values.set(key, value),
  };
  const read = (key: string) => JSON.parse(values.get(key) ?? "null");
  return { client: client as object as RedisClient, read };
};

describe("MetricsService persistence", () => {
  let service: MetricsService | null = null;

  afterEach(() => service?.stop());

  const start = async (redisClient: RedisClient) => {
    service = new MetricsService(io as Server, { redisClient });
    await service.initialize();
    return service;
  };

  it("loads stored data and writes it back in the same shape", async () => {
    const recent = Date.now() - 1_000;
    const stored = {
      [KEYS.metrics]: {
        totalAIMessages: 4,
        totalUserMessages: 2,
        totalMessages: 6,
        messagesPerMinute: 9,
        activeUsers: 3,
        activeRooms: 2,
      },
      [KEYS.history]: [
        { type: "ai", timestamp: 1 },
        { type: "user", timestamp: recent },
        { type: "bogus", timestamp: recent },
      ],
      [KEYS.providerStats]: [
        { provider: "z", model: "m", requests: "2", errors: 1 },
        {
          provider: "a",
          model: "m",
          requests: 2,
          errors: 0,
          totalResponseTimeMs: 301,
        },
        { model: "no-provider" },
      ],
      [KEYS.errorLogs]: [
        { provider: "z", model: "m", message: "429 slow down", timestamp: 5 },
        { provider: "z" },
      ],
    };
    const redis = makeRedis(stored);
    const metrics = await start(redis.client);

    const report = metrics.getDetailedMetrics();
    expect(report).toMatchObject({
      totalAIMessages: 4,
      totalUserMessages: 2,
      totalMessages: 6,
      messagesPerMinute: 1,
      activeUsers: 0,
      activeRooms: 0,
      hourly: { aiMessages: 0, userMessages: 1, totalMessages: 1 },
      errorLogs: [
        { provider: "z", model: "m", kind: "rate-limit", timestamp: 5 },
      ],
    });
    expect(report.providerModelStats).toEqual([
      {
        provider: "a",
        model: "m",
        requests: 2,
        errors: 0,
        meanResponseTimeMs: 151,
      },
      {
        provider: "z",
        model: "m",
        requests: 2,
        errors: 1,
        meanResponseTimeMs: 0,
      },
    ]);
    expect(Object.keys(report).sort()).toEqual(
      [
        "activeRooms",
        "activeUsers",
        "deployedAt",
        "errorLogs",
        "hourly",
        "messagesPerMinute",
        "providerModelStats",
        "timestamp",
        "totalAIMessages",
        "totalMessages",
        "totalUserMessages",
        "uptime",
      ].sort(),
    );

    await metrics.flushPersistence();

    expect(redis.read(KEYS.metrics)).toEqual({
      ...stored[KEYS.metrics],
      messagesPerMinute: 1,
      activeUsers: 0,
      activeRooms: 0,
    });
    expect(redis.read(KEYS.history)).toEqual([
      { type: "user", timestamp: recent },
    ]);
    expect(redis.read(KEYS.providerStats)).toEqual([
      {
        provider: "a",
        model: "m",
        requests: 2,
        errors: 0,
        totalResponseTimeMs: 301,
      },
      {
        provider: "z",
        model: "m",
        requests: 2,
        errors: 1,
        totalResponseTimeMs: 0,
      },
    ]);
    expect(redis.read(KEYS.errorLogs)).toEqual([stored[KEYS.errorLogs][0]]);
  });

  it("starts from zero when nothing is stored", async () => {
    const redis = makeRedis({});
    const metrics = await start(redis.client);
    metrics.recordAIError({ errorMessage: "boom" });
    await metrics.flushPersistence();

    expect(redis.read(KEYS.metrics)).toMatchObject({ totalMessages: 0 });
    expect(redis.read(KEYS.history)).toEqual([]);
    expect(redis.read(KEYS.providerStats)).toEqual([
      {
        provider: "unknown",
        model: "unknown",
        requests: 1,
        errors: 1,
        totalResponseTimeMs: 0,
      },
    ]);
    expect(redis.read(KEYS.errorLogs)).toMatchObject([{ message: "boom" }]);
  });

  it("keeps saving when one stored part is corrupt", async () => {
    const { client, read } = makeRedis({
      [KEYS.metrics]: { totalUserMessages: 500, totalMessages: 500 },
    });
    await client.set(KEYS.errorLogs, "[{");
    const metrics = await start(client);

    metrics.recordUserMessage("default", "Ada", {});
    await metrics.flushPersistence();

    expect(read(KEYS.metrics)).toMatchObject({ totalUserMessages: 501 });
    expect(read(KEYS.errorLogs)).toEqual([]);
  });

  // Redis answers LOADING while it reads its dump after a restart
  it("leaves the stored totals alone when they could not be loaded", async () => {
    const { client, read } = makeRedis({
      [KEYS.metrics]: { totalUserMessages: 500 },
    });
    client.get = async () => {
      throw new Error("LOADING Redis is loading the dataset in memory");
    };
    const metrics = await start(client);

    metrics.recordUserMessage("default", "Ada", {});
    await metrics.flushPersistence();

    expect(read(KEYS.metrics)).toEqual({ totalUserMessages: 500 });
  });
});
