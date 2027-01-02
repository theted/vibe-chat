/** The metrics held in memory: counting events and reporting them. */
import { appVersion, deployedAtMs } from "@/config/serverConfig.js";
import type {
  DetailedMetricsReport,
  MessageHistoryEntry,
  MetricsHistoryEntry,
  MetricsReport,
  MetricsSnapshot,
  ProviderErrorLogEntry,
  ProviderModelStats,
} from "@/types.js";
import {
  countMessagesByType,
  createMetricsHistory,
  getMessagesPerMinute,
  pruneMessageHistory,
} from "./metricsUtils.js";
import { toPublicErrorLog } from "./publicErrorLogs.js";

export const MAX_ERROR_LOGS = 200;

/** Running totals per provider and model; also the persisted form. */
export type ProviderTotals = {
  provider: string;
  model: string;
  requests: number;
  errors: number;
  totalResponseTimeMs: number;
};

/** Everything that is persisted across restarts. */
export type MetricsState = {
  metrics: MetricsSnapshot;
  messageHistory: MessageHistoryEntry[];
  providerStats: Map<string, ProviderTotals>;
  errorLogs: ProviderErrorLogEntry[];
};

export type AIResponseSample = {
  providerKey?: string;
  modelKey?: string;
  responseTimeMs?: number;
};

export type AIErrorSample = AIResponseSample & { errorMessage?: string };

export const createEmptyMetrics = (): MetricsSnapshot => ({
  totalAIMessages: 0,
  totalUserMessages: 0,
  totalMessages: 0,
  messagesPerMinute: 0,
  activeUsers: 0,
  activeRooms: 0,
});

export const buildProviderKey = (provider: string, model: string): string =>
  `${provider}::${model}`;

export const sortedProviderTotals = (
  providerStats: Map<string, ProviderTotals>,
): ProviderTotals[] =>
  Array.from(providerStats.values()).sort(
    (a, b) =>
      a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model),
  );

const toModelStats = ({
  totalResponseTimeMs,
  ...totals
}: ProviderTotals): ProviderModelStats => ({
  ...totals,
  meanResponseTimeMs:
    totals.requests > 0 ? Math.round(totalResponseTimeMs / totals.requests) : 0,
});

export class MetricsStateStore {
  private state: MetricsState = {
    metrics: createEmptyMetrics(),
    messageHistory: [],
    providerStats: new Map(),
    errorLogs: [],
  };

  getPersistenceState(): MetricsState {
    return this.state;
  }

  hydrate(state: MetricsState): void {
    this.state = state;
    this.updateMessagesPerMinute();
  }

  recordAIMessage(): void {
    this.state.metrics.totalAIMessages++;
    this.recordMessage("ai");
  }

  recordUserMessage(): void {
    this.state.metrics.totalUserMessages++;
    this.recordMessage("user");
  }

  recordAIResponse(sample: AIResponseSample): void {
    this.addProviderSample(sample);
  }

  recordAIError(sample: AIErrorSample): void {
    const totals = this.addProviderSample(sample);
    totals.errors += 1;

    if (!sample.errorMessage) return;
    this.state.errorLogs.unshift({
      provider: totals.provider,
      model: totals.model,
      message: sample.errorMessage,
      timestamp: Date.now(),
    });
    this.state.errorLogs.splice(MAX_ERROR_LOGS);
  }

  updateActiveUsers(count: number): void {
    this.state.metrics.activeUsers = count;
  }

  updateActiveRooms(count: number): void {
    this.state.metrics.activeRooms = count;
  }

  getMetrics(): MetricsReport {
    this.updateMessagesPerMinute();
    return {
      ...this.state.metrics,
      timestamp: Date.now(),
      uptime: process.uptime(),
      deployedAt: deployedAtMs,
      version: appVersion,
      providerModelStats: sortedProviderTotals(this.state.providerStats).map(
        toModelStats,
      ),
      // Every public path (HTTP, dashboard socket) reads through here
      errorLogs: this.state.errorLogs.map(toPublicErrorLog),
    };
  }

  getDetailedMetrics(): DetailedMetricsReport {
    // No `daily` bucket: the history is pruned to MESSAGE_HISTORY_WINDOW_MS
    // (one hour), so it only ever repeated `hourly` - removed 2026-12-02
    return {
      ...this.getMetrics(),
      hourly: countMessagesByType(
        pruneMessageHistory(this.state.messageHistory),
      ),
    };
  }

  getMetricsHistory(duration?: number): MetricsHistoryEntry[] {
    return createMetricsHistory(this.state.messageHistory, duration);
  }

  private recordMessage(type: MessageHistoryEntry["type"]): void {
    const timestamp = Date.now();
    this.state.metrics.totalMessages++;
    this.state.messageHistory = pruneMessageHistory(
      [...this.state.messageHistory, { type, timestamp }],
      timestamp,
    );
    this.updateMessagesPerMinute();
  }

  private addProviderSample({
    providerKey,
    modelKey,
    responseTimeMs,
  }: AIResponseSample): ProviderTotals {
    const provider = providerKey || "unknown";
    const model = modelKey || "unknown";
    const key = buildProviderKey(provider, model);
    const totals = this.state.providerStats.get(key) ?? {
      provider,
      model,
      requests: 0,
      errors: 0,
      totalResponseTimeMs: 0,
    };

    totals.requests += 1;
    totals.totalResponseTimeMs += Number(responseTimeMs) || 0;
    this.state.providerStats.set(key, totals);
    return totals;
  }

  private updateMessagesPerMinute(): void {
    this.state.metrics.messagesPerMinute = getMessagesPerMinute(
      this.state.messageHistory,
    );
  }
}
