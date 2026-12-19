import type { Server } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { DASHBOARD_ROOM_ID } from "@/config/serverConfig.js";
import type { MetricsHistoryEntry, MetricsSnapshot } from "@/types.js";
import type { RedisClient } from "./RedisClient.js";
import type { MetricsBucket } from "./metricsUtils.js";
import {
  loadMetricsState,
  persistMetricsState,
  type MetricsRedisKeys,
} from "./metricsPersistence.js";
import { MetricsStateStore } from "./MetricsStateStore.js";

type MetricsServiceOptions = {
  redisClient?: RedisClient | null;
  metricsKey?: string;
  historyKey?: string;
};

const BROADCAST_THROTTLE_MS = 2000;
const BROADCAST_HEARTBEAT_MS = 5000;
const PERSISTENCE_THROTTLE_MS = 1000;
const MIN_PERSIST_DELAY_MS = 50;

/**
 * Tracks chat metrics, persists them to Redis and pushes updates to the
 * sockets watching the dashboard.
 */
export class MetricsService {
  private io: Server;
  private redis: RedisClient | null;
  private redisKeys: MetricsRedisKeys;
  private store: MetricsStateStore;
  private lastBroadcast: number;
  private broadcastInterval: number;
  private persistenceThrottleMs: number;
  private lastPersist: number;
  private pendingPersistTimeout: NodeJS.Timeout | null;
  private broadcastTimer: NodeJS.Timeout | null = null;

  constructor(io: Server, options: MetricsServiceOptions = {}) {
    this.io = io;
    this.redis = options.redisClient ?? null;
    this.redisKeys = {
      metrics: options.metricsKey || "metrics-service:metrics",
      history: options.historyKey || "metrics-service:history",
      providerStats: "metrics-service:provider-stats",
      errorLogs: "metrics-service:error-logs",
    };
    this.store = new MetricsStateStore();
    this.lastBroadcast = Date.now();
    this.broadcastInterval = BROADCAST_THROTTLE_MS;
    this.persistenceThrottleMs = PERSISTENCE_THROTTLE_MS;
    this.lastPersist = 0;
    this.pendingPersistTimeout = null;

    this.startMetricsBroadcast();
  }

  async initialize(): Promise<void> {
    if (!this.redis) {
      return;
    }

    try {
      const state = await loadMetricsState(
        this.redis,
        this.redisKeys,
        this.store.currentMetrics,
        this.store.maxErrorLogs,
      );
      this.store.hydrate(state);
      this.lastPersist = Date.now();
    } catch (error) {
      console.error("⚠️  Failed to load metrics from Redis:", error);
    }
  }

  markDirty(): void {
    if (!this.redis) {
      return;
    }

    const now = Date.now();
    const elapsed = now - this.lastPersist;

    if (elapsed >= this.persistenceThrottleMs) {
      this.flushPersistence();
      return;
    }

    if (this.pendingPersistTimeout) {
      return;
    }

    const delay = Math.max(
      this.persistenceThrottleMs - elapsed,
      MIN_PERSIST_DELAY_MS,
    );
    this.pendingPersistTimeout = setTimeout(() => {
      this.pendingPersistTimeout = null;
      this.flushPersistence();
    }, delay);
  }

  flushPersistence(): Promise<void> | undefined {
    if (!this.redis) {
      return;
    }

    if (this.pendingPersistTimeout) {
      clearTimeout(this.pendingPersistTimeout);
      this.pendingPersistTimeout = null;
    }

    this.lastPersist = Date.now();

    return persistMetricsState(
      this.redis,
      this.redisKeys,
      this.store.getPersistenceState(),
    ).catch((error) => {
      console.error("⚠️  Failed to persist metrics to Redis:", error);
      this.lastPersist = 0;
    });
  }

  /** A change to the store: schedule a save and tell the dashboard. */
  private commit(): void {
    this.markDirty();
    this.broadcastMetrics();
  }

  // The store aggregates globally; the identifiers stay in the signature so
  // call sites read clearly and a per-room breakdown has them to hand.
  recordAIMessage(_roomId: string, _aiId: string, _message: unknown): void {
    this.store.recordAIMessage();
    this.commit();
  }

  recordAIResponse(params: {
    providerKey?: string;
    modelKey?: string;
    responseTimeMs?: number;
  }): void {
    this.store.recordAIResponse(params);
    this.commit();
  }

  recordAIError(params: {
    providerKey?: string;
    modelKey?: string;
    responseTimeMs?: number;
    errorMessage?: string;
  }): void {
    this.store.recordAIError(params);
    this.commit();
  }

  recordUserMessage(
    _roomId: string,
    _username: string,
    _message: unknown,
  ): void {
    this.store.recordUserMessage();
    this.commit();
  }

  updateActiveUsers(count: number): void {
    this.store.updateActiveUsers(count);
    this.commit();
  }

  updateActiveRooms(count: number): void {
    this.store.updateActiveRooms(count);
    this.commit();
  }

  getMetrics(): MetricsSnapshot & {
    timestamp: number;
    uptime: number;
    deployedAt: number | null;
  } {
    return this.store.getMetrics();
  }

  getDetailedMetrics(): MetricsSnapshot & {
    timestamp: number;
    uptime: number;
    deployedAt: number | null;
    hourly: MetricsBucket;
  } {
    return this.store.getDetailedMetrics();
  }

  /**
   * Push the current metrics to the dashboard, at most once per throttle
   * window. Only the dashboard room hears it: chat sockets have no use for
   * it. Error logs in it carry a kind, never raw provider text.
   */
  broadcastMetrics(): void {
    const now = Date.now();
    if (now - this.lastBroadcast < this.broadcastInterval) {
      return;
    }

    this.lastBroadcast = now;
    this.io
      .to(DASHBOARD_ROOM_ID)
      .emit(SOCKET_EVENTS.METRICS_UPDATE, this.getMetrics());
  }

  startMetricsBroadcast(): void {
    if (this.broadcastTimer) return;
    this.broadcastTimer = setInterval(() => {
      this.broadcastMetrics();
    }, BROADCAST_HEARTBEAT_MS);
    // Never the reason the process stays alive
    this.broadcastTimer.unref?.();
  }

  /** Stop the heartbeat and any pending save (shutdown, tests). */
  stop(): void {
    if (this.broadcastTimer) {
      clearInterval(this.broadcastTimer);
      this.broadcastTimer = null;
    }
    if (this.pendingPersistTimeout) {
      clearTimeout(this.pendingPersistTimeout);
      this.pendingPersistTimeout = null;
    }
  }

  getMetricsHistory(duration?: number): MetricsHistoryEntry[] {
    return this.store.getMetricsHistory(duration);
  }
}
