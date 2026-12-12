import { describe, expect, it } from "bun:test";

import {
  MESSAGE_HISTORY_WINDOW_MS,
  METRICS_HISTORY_INTERVAL_MS,
  clampHistoryDuration,
  createMetricsHistory,
} from "./metricsUtils.js";

const NOW = 1_700_000_000_000;
const FULL_WINDOW_BUCKETS =
  MESSAGE_HISTORY_WINDOW_MS / METRICS_HISTORY_INTERVAL_MS;

describe("clampHistoryDuration", () => {
  it("keeps a duration inside the stored window", () => {
    expect(clampHistoryDuration(10 * 60 * 1000)).toBe(10 * 60 * 1000);
  });

  it.each([1e16, Number.POSITIVE_INFINITY])(
    "caps %p at the stored window",
    (duration) => {
      expect(clampHistoryDuration(duration)).toBe(MESSAGE_HISTORY_WINDOW_MS);
    },
  );

  it.each([0, -1, Number.NaN, "600000", null, undefined, {}])(
    "falls back to the stored window for %p",
    (duration) => {
      expect(clampHistoryDuration(duration)).toBe(MESSAGE_HISTORY_WINDOW_MS);
    },
  );
});

describe("createMetricsHistory", () => {
  it("never builds more buckets than the stored window holds", () => {
    // 1e16 ms used to ask for 3.3e10 buckets: a RangeError that reached the
    // uncaughtException handler and exited the server
    expect(createMetricsHistory([], 1e16, NOW)).toHaveLength(
      FULL_WINDOW_BUCKETS,
    );
  });

  it("counts each message in the bucket its timestamp falls in", () => {
    const history = createMetricsHistory(
      [
        { type: "user", timestamp: NOW - 60_000 },
        { type: "ai", timestamp: NOW - 30_000 },
        { type: "ai", timestamp: NOW - 9 * 60_000 },
      ],
      10 * 60_000,
      NOW,
    );

    expect(history).toEqual([
      {
        timestamp: NOW - 10 * 60_000,
        aiMessages: 1,
        userMessages: 0,
        totalMessages: 1,
      },
      {
        timestamp: NOW - 5 * 60_000,
        aiMessages: 1,
        userMessages: 1,
        totalMessages: 2,
      },
    ]);
  });
});
