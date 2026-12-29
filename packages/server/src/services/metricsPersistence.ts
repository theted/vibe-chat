/**
 * The Redis format of the metrics: one JSON value per part. Production data
 * written by earlier releases must keep loading.
 */
import type { MessageHistoryEntry, ProviderErrorLogEntry } from "@/types.js";
import {
  buildProviderKey,
  createEmptyMetrics,
  MAX_ERROR_LOGS,
  sortedProviderTotals,
  type MetricsState,
  type ProviderTotals,
} from "./MetricsStateStore.js";
import { pruneMessageHistory } from "./metricsUtils.js";
import type { RedisClient } from "./RedisClient.js";

const REDIS_KEYS = {
  metrics: "metrics-service:metrics",
  history: "metrics-service:history",
  providerStats: "metrics-service:provider-stats",
  errorLogs: "metrics-service:error-logs",
} as const;

/**
 * One stored part; null when it was never stored or can't be read, so a
 * corrupt value is replaced by the next save instead of blocking them all.
 */
const parsePart = (json: string | null): unknown => {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch (error) {
    console.error("⚠️  Ignoring a corrupt metrics value in Redis:", error);
    return null;
  }
};

/** The valid entries of a stored JSON array; anything else is dropped. */
const parseList = <T>(
  json: string | null,
  isValid: (entry: Partial<T>) => boolean,
): T[] => {
  const parsed = parsePart(json);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (entry): entry is T => Boolean(entry) && isValid(entry as Partial<T>),
  );
};

const isHistoryEntry = ({ type, timestamp }: Partial<MessageHistoryEntry>) =>
  typeof timestamp === "number" && (type === "ai" || type === "user");

const hasModel = ({ provider, model }: Partial<ProviderTotals>) =>
  typeof provider === "string" && typeof model === "string";

const isErrorLog = (entry: Partial<ProviderErrorLogEntry>) =>
  hasModel(entry) &&
  typeof entry.message === "string" &&
  typeof entry.timestamp === "number";

const toProviderStats = (json: string | null): Map<string, ProviderTotals> =>
  new Map(
    parseList<ProviderTotals>(json, hasModel).map((entry) => [
      buildProviderKey(entry.provider, entry.model),
      {
        provider: entry.provider,
        model: entry.model,
        requests: Number(entry.requests) || 0,
        errors: Number(entry.errors) || 0,
        totalResponseTimeMs: Number(entry.totalResponseTimeMs) || 0,
      },
    ]),
  );

/** Read the stored metrics; parts never stored or corrupt start empty. */
export const loadMetricsState = async (
  redis: RedisClient,
): Promise<MetricsState> => {
  const [metricsJson, historyJson, providerStatsJson, errorLogsJson] =
    await Promise.all([
      redis.get(REDIS_KEYS.metrics),
      redis.get(REDIS_KEYS.history),
      redis.get(REDIS_KEYS.providerStats),
      redis.get(REDIS_KEYS.errorLogs),
    ]);

  return {
    metrics: {
      ...createEmptyMetrics(),
      ...(parsePart(metricsJson) as Partial<MetricsState["metrics"]> | null),
      // Nobody is connected to a server that is only now starting
      activeUsers: 0,
      activeRooms: 0,
    },
    messageHistory: pruneMessageHistory(
      parseList<MessageHistoryEntry>(historyJson, isHistoryEntry),
    ),
    providerStats: toProviderStats(providerStatsJson),
    errorLogs: parseList<ProviderErrorLogEntry>(
      errorLogsJson,
      isErrorLog,
    ).slice(0, MAX_ERROR_LOGS),
  };
};

export const persistMetricsState = async (
  redis: RedisClient,
  { metrics, messageHistory, providerStats, errorLogs }: MetricsState,
): Promise<void> => {
  await Promise.all([
    redis.set(REDIS_KEYS.metrics, JSON.stringify(metrics)),
    redis.set(REDIS_KEYS.history, JSON.stringify(messageHistory)),
    redis.set(
      REDIS_KEYS.providerStats,
      JSON.stringify(sortedProviderTotals(providerStats)),
    ),
    redis.set(REDIS_KEYS.errorLogs, JSON.stringify(errorLogs)),
  ]);
};
