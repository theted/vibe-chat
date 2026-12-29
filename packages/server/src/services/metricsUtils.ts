/** Counting over the timestamps of recent messages. */
import type { MessageHistoryEntry, MetricsHistoryEntry } from "@/types.js";

/** How much message history is kept, and so the most a query can cover. */
export const MESSAGE_HISTORY_WINDOW_MS = 60 * 60 * 1000;
export const METRICS_HISTORY_INTERVAL_MS = 5 * 60 * 1000;
const MESSAGE_RATE_WINDOW_MS = 60 * 1000;

export type MetricsBucket = Omit<MetricsHistoryEntry, "timestamp">;

export const pruneMessageHistory = (
  history: MessageHistoryEntry[],
  now = Date.now(),
): MessageHistoryEntry[] =>
  history.filter(
    (message) => message.timestamp > now - MESSAGE_HISTORY_WINDOW_MS,
  );

export const getMessagesPerMinute = (
  history: MessageHistoryEntry[],
  now = Date.now(),
): number =>
  history.filter((message) => message.timestamp > now - MESSAGE_RATE_WINDOW_MS)
    .length;

export const countMessagesByType = (
  messages: MessageHistoryEntry[],
): MetricsBucket => {
  const aiMessages = messages.filter((message) => message.type === "ai").length;
  return {
    aiMessages,
    userMessages: messages.length - aiMessages,
    totalMessages: messages.length,
  };
};

/**
 * The span a history request may cover. `duration` arrives straight from a
 * socket payload or a query string: anything that is not a positive number
 * gets the full window, and nothing exceeds it - the store keeps no more,
 * and an unbounded value used to allocate one bucket per 5 minutes of it
 * (a RangeError that took the process down, or a frozen event loop).
 */
export const clampHistoryDuration = (duration: unknown): number =>
  typeof duration === "number" && Number.isFinite(duration) && duration > 0
    ? Math.min(duration, MESSAGE_HISTORY_WINDOW_MS)
    : MESSAGE_HISTORY_WINDOW_MS;

/** Message counts per interval, oldest first, covering the clamped duration. */
export const createMetricsHistory = (
  history: MessageHistoryEntry[],
  requestedDuration: unknown = MESSAGE_HISTORY_WINDOW_MS,
  now = Date.now(),
): MetricsHistoryEntry[] => {
  const duration = clampHistoryDuration(requestedDuration);
  const length = Math.ceil(duration / METRICS_HISTORY_INTERVAL_MS);

  return Array.from({ length }, (_, index) => {
    const start = now - duration + index * METRICS_HISTORY_INTERVAL_MS;
    const end = start + METRICS_HISTORY_INTERVAL_MS;
    const inInterval = history.filter(
      (message) => message.timestamp >= start && message.timestamp < end,
    );
    return { timestamp: start, ...countMessagesByType(inInterval) };
  });
};
