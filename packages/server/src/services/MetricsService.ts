import type { Server } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { DASHBOARD_ROOM_ID } from "@/config/serverConfig.js";
import type {
  DetailedMetricsReport,
  MetricsHistoryEntry,
  MetricsReport,
} from "@/types.js";
import { loadMetricsState, persistMetricsState } from "./metricsPersistence.js";
import {
  MetricsStateStore,
  type AIErrorSample,
  type AIResponseSample,
} from "./MetricsStateStore.js";
import type { RedisClient } from "./RedisClient.js";

type MetricsServiceOptions = {
  redisClient?: RedisClient | null;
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
  private store = new MetricsStateStore();
  private lastBroadcast = Date.now();
  private lastPersist = 0;
  private pendingPersistTimeout: NodeJS.Timeout | null = null;
  private broadcastTimer: NodeJS.Timeout | null;

  constructor(io: Server, { redisClient = null }: MetricsServiceOptions = {}) {
    this.io = io;
    this.redis = redisClient;
    this.broadcastTimer = setInterval(
      () => this.broadcastMetrics(),
      BROADCAST_HEARTBEAT_MS,
    );
    // Never the reason the process stays alive
    this.broadcastTimer.unref?.();
  }

  /** Restore what an earlier run persisted. */
  async initialize(): Promise<void> {
    if (!this.redis) return;

    try {
      this.store.hydrate(await loadMetricsState(this.redis));
      this.lastPersist = Date.now();
    } catch (error) {
      // Saving now would replace the stored totals with this run's zeros
      this.redis = null;
      console.error(
        "⚠️  Failed to load metrics from Redis, not saving any until restart:",
        error,
      );
    }
  }

  /** Save now, cancelling any scheduled save. Never rejects. */
  async flushPersistence(): Promise<void> {
    if (!this.redis) return;

    this.cancelPendingPersist();
    this.lastPersist = Date.now();

    try {
      await persistMetricsState(this.redis, this.store.getPersistenceState());
    } catch (error) {
      console.error("⚠️  Failed to persist metrics to Redis:", error);
      this.lastPersist = 0;
    }
  }

  // The store aggregates globally; the identifiers stay in the signature so
  // call sites read clearly and a per-room breakdown has them to hand.
  recordAIMessage(_roomId: string, _aiId: string, _message: unknown): void {
    this.store.recordAIMessage();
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

  recordAIResponse(sample: AIResponseSample): void {
    this.store.recordAIResponse(sample);
    this.commit();
  }

  recordAIError(sample: AIErrorSample): void {
    this.store.recordAIError(sample);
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

  getMetrics(): MetricsReport {
    return this.store.getMetrics();
  }

  getDetailedMetrics(): DetailedMetricsReport {
    return this.store.getDetailedMetrics();
  }

  getMetricsHistory(duration?: number): MetricsHistoryEntry[] {
    return this.store.getMetricsHistory(duration);
  }

  /** Stop the heartbeat and any pending save (shutdown, tests). */
  stop(): void {
    if (this.broadcastTimer) {
      clearInterval(this.broadcastTimer);
      this.broadcastTimer = null;
    }
    this.cancelPendingPersist();
  }

  /** A change to the store: schedule a save and tell the dashboard. */
  private commit(): void {
    this.schedulePersist();
    this.broadcastMetrics();
  }

  /** Save at once, or at the end of the current throttle window. */
  private schedulePersist(): void {
    if (!this.redis) return;

    const elapsed = Date.now() - this.lastPersist;
    if (elapsed >= PERSISTENCE_THROTTLE_MS) {
      void this.flushPersistence();
      return;
    }

    this.pendingPersistTimeout ??= setTimeout(
      () => {
        this.pendingPersistTimeout = null;
        void this.flushPersistence();
      },
      Math.max(PERSISTENCE_THROTTLE_MS - elapsed, MIN_PERSIST_DELAY_MS),
    );
  }

  private cancelPendingPersist(): void {
    if (!this.pendingPersistTimeout) return;
    clearTimeout(this.pendingPersistTimeout);
    this.pendingPersistTimeout = null;
  }

  /**
   * Push the current metrics to the dashboard, at most once per throttle
   * window. Only the dashboard room hears it: chat sockets have no use for
   * it. Error logs in it carry a kind, never raw provider text.
   */
  private broadcastMetrics(): void {
    const now = Date.now();
    if (now - this.lastBroadcast < BROADCAST_THROTTLE_MS) return;

    this.lastBroadcast = now;
    this.io
      .to(DASHBOARD_ROOM_ID)
      .emit(SOCKET_EVENTS.METRICS_UPDATE, this.getMetrics());
  }
}
