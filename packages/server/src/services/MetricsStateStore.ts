import { deployedAtMs } from "@/config/serverConfig.js";
import type {
  MessageHistoryEntry,
  MetricsHistoryEntry,
  MetricsSnapshot,
  ProviderErrorLogEntry,
} from "@/types.js";
import {
  countMessagesByType,
  createEmptyMetrics,
  createMetricsHistory,
  DEFAULT_MAX_ERROR_LOGS,
  getMessagesPerMinute,
  getProviderStatsSnapshot,
  MESSAGE_HISTORY_WINDOW_MS,
  pruneMessageHistory,
  recordProviderMetric,
  type MetricsBucket,
  type ProviderModelStatsInternal,
} from "./metricsUtils.js";
import type { MetricsState } from "./metricsPersistence.js";
import { toPublicErrorLog } from "./publicErrorLogs.js";

export class MetricsStateStore {
  private metrics: MetricsSnapshot;
  private messageHistory: MessageHistoryEntry[];
  private providerStats: Map<string, ProviderModelStatsInternal>;
  private errorLogs: ProviderErrorLogEntry[];
  readonly maxErrorLogs: number;

  constructor(maxErrorLogs = DEFAULT_MAX_ERROR_LOGS) {
    this.metrics = createEmptyMetrics();
    this.messageHistory = [];
    this.providerStats = new Map();
    this.errorLogs = [];
    this.maxErrorLogs = maxErrorLogs;
  }

  get currentMetrics(): MetricsSnapshot {
    return this.metrics;
  }

  getPersistenceState(): MetricsState {
    return {
      metrics: this.metrics,
      messageHistory: this.messageHistory,
      providerStats: this.providerStats,
      errorLogs: this.errorLogs,
    };
  }

  hydrate(state: MetricsState): void {
    this.metrics = state.metrics;
    this.messageHistory = state.messageHistory;
    this.providerStats = state.providerStats;
    this.errorLogs = state.errorLogs;
    this.updateMessagesPerMinute();
  }

  recordAIMessage(): void {
    this.metrics.totalAIMessages++;
    this.metrics.totalMessages++;
    this.addMessageToHistory("ai", Date.now());
    this.updateMessagesPerMinute();
  }

  recordUserMessage(): void {
    this.metrics.totalUserMessages++;
    this.metrics.totalMessages++;
    this.addMessageToHistory("user", Date.now());
    this.updateMessagesPerMinute();
  }

  recordAIResponse(params: {
    providerKey?: string;
    modelKey?: string;
    responseTimeMs?: number;
  }): void {
    recordProviderMetric(this.providerStats, params);
  }

  recordAIError(params: {
    providerKey?: string;
    modelKey?: string;
    responseTimeMs?: number;
    errorMessage?: string;
  }): void {
    const stats = recordProviderMetric(this.providerStats, {
      ...params,
      isError: true,
    });

    if (!params.errorMessage) {
      return;
    }

    this.errorLogs.unshift({
      provider: stats.provider,
      model: stats.model,
      message: params.errorMessage,
      timestamp: Date.now(),
    });
    if (this.errorLogs.length > this.maxErrorLogs) {
      this.errorLogs.length = this.maxErrorLogs;
    }
  }

  private addMessageToHistory(
    type: MessageHistoryEntry["type"],
    timestamp: number,
  ): void {
    this.messageHistory.push({ type, timestamp });
    this.pruneMessageHistory(MESSAGE_HISTORY_WINDOW_MS, timestamp);
  }

  private pruneMessageHistory(
    windowMs = MESSAGE_HISTORY_WINDOW_MS,
    referenceTimestamp = Date.now(),
  ): void {
    this.messageHistory = pruneMessageHistory(
      this.messageHistory,
      windowMs,
      referenceTimestamp,
    );
  }

  private updateMessagesPerMinute(): void {
    this.metrics.messagesPerMinute = getMessagesPerMinute(this.messageHistory);
  }

  updateActiveUsers(count: number): void {
    this.metrics.activeUsers = count;
  }

  updateActiveRooms(count: number): void {
    this.metrics.activeRooms = count;
  }

  getMetrics(): MetricsSnapshot & {
    timestamp: number;
    uptime: number;
    deployedAt: number | null;
  } {
    this.updateMessagesPerMinute();
    return {
      ...this.metrics,
      timestamp: Date.now(),
      uptime: process.uptime(),
      deployedAt: deployedAtMs,
      providerModelStats: getProviderStatsSnapshot(this.providerStats),
      // Every public path (HTTP, dashboard socket) reads through here
      errorLogs: this.errorLogs.map(toPublicErrorLog),
    };
  }

  getDetailedMetrics(): MetricsSnapshot & {
    timestamp: number;
    uptime: number;
    deployedAt: number | null;
    hourly: MetricsBucket;
  } {
    // No `daily` bucket: the history is pruned to MESSAGE_HISTORY_WINDOW_MS
    // (one hour), so it only ever repeated `hourly` - removed 2026-12-02
    return {
      ...this.getMetrics(),
      hourly: countMessagesByType(
        this.messageHistory,
        Date.now() - MESSAGE_HISTORY_WINDOW_MS,
      ),
    };
  }

  getMetricsHistory(duration?: number): MetricsHistoryEntry[] {
    return createMetricsHistory(this.messageHistory, duration);
  }
}
