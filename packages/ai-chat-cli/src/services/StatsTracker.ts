/**
 * Stats Tracker backed by Redis
 *
 * Tracks global message counters and stores the latest messages
 * if Redis is configured. Gracefully degrades to a no-op when Redis
 * is unavailable or the dependency is not installed.
 */

import type { RedisClientType } from "redis";

import {
  STATS_LATEST_MESSAGES_KEY,
  STATS_MAX_CONTENT_LENGTH,
  STATS_MAX_LATEST_MESSAGES,
  STATS_TOTAL_AI_MESSAGES_KEY,
  STATS_TOTAL_MESSAGES_KEY,
  STATS_TOTAL_USER_MESSAGES_KEY,
} from "@/config/statsConstants.js";
import type { ConversationEntry } from "@/types/cli.js";
import { getErrorMessage } from "@/utils/errors.js";

type ClientFactory = () => Promise<RedisClientType | null>;

interface MessageStats extends Pick<ConversationEntry, "role" | "content"> {
  provider: string;
  model?: string;
}

const TOTAL_KEY_BY_ROLE: Record<MessageStats["role"], string> = {
  assistant: STATS_TOTAL_AI_MESSAGES_KEY,
  user: STATS_TOTAL_USER_MESSAGES_KEY,
};

const connectToRedis: ClientFactory = async () => {
  const { createClient } = await import("redis");
  const { REDIS_URL, REDIS_HOST, REDIS_PORT, REDIS_PASSWORD } = process.env;
  // By default an unreachable Redis is retried forever, which would keep the
  // CLI from ever ending
  const reconnectStrategy = false;
  const client: RedisClientType = REDIS_URL
    ? createClient({ url: REDIS_URL, socket: { reconnectStrategy } })
    : createClient({
        socket: {
          host: REDIS_HOST || "127.0.0.1",
          port: Number(REDIS_PORT || 6379),
          reconnectStrategy,
        },
        password: REDIS_PASSWORD,
      });

  client.on("error", (error: Error) => {
    console.warn(`Redis stats client error: ${error.message}`);
  });

  await client.connect();
  console.log("Redis stats tracker connected");
  return client;
};

export class StatsTracker {
  private enabled = Boolean(
    process.env.REDIS_URL || process.env.REDIS_HOST || process.env.REDIS_PORT,
  );
  private clientPromise: Promise<RedisClientType | null> | null = null;
  private readonly clientFactory: ClientFactory;

  constructor({
    clientFactory = connectToRedis,
  }: { clientFactory?: ClientFactory } = {}) {
    this.clientFactory = clientFactory;
  }

  /** Whether messages are being recorded. */
  isEnabled(): boolean {
    return this.enabled;
  }

  /** Counts a message. Never rejects: stats must not break a conversation. */
  async recordMessage({
    role,
    content,
    provider,
    model,
  }: MessageStats): Promise<void> {
    if (!this.enabled) return;
    try {
      this.clientPromise ??= this.connect();
      const client = await this.clientPromise;
      if (!client) return;

      const storedMessage = JSON.stringify({
        timestamp: new Date().toISOString(),
        role,
        provider,
        model: model ?? null,
        content: content.slice(0, STATS_MAX_CONTENT_LENGTH),
      });

      const pipeline = client.multi();
      pipeline.incr(STATS_TOTAL_MESSAGES_KEY);
      pipeline.incr(TOTAL_KEY_BY_ROLE[role]);
      pipeline.lPush(STATS_LATEST_MESSAGES_KEY, storedMessage);
      pipeline.lTrim(
        STATS_LATEST_MESSAGES_KEY,
        0,
        STATS_MAX_LATEST_MESSAGES - 1,
      );
      await pipeline.exec();
    } catch (error) {
      console.warn(`Failed to record stats: ${getErrorMessage(error)}`);
    }
  }

  /** Sends what is still pending and disconnects, so the process can end. */
  async close(): Promise<void> {
    try {
      const client = await this.clientPromise;
      await client?.quit();
    } catch (error) {
      console.warn(`Failed to close stats: ${getErrorMessage(error)}`);
    }
  }

  private async connect(): Promise<RedisClientType | null> {
    let client: RedisClientType | null = null;
    try {
      client = await this.clientFactory();
    } catch (error) {
      console.warn(`Redis stats tracker disabled: ${getErrorMessage(error)}`);
    }
    this.enabled = client !== null;
    return client;
  }
}

export const statsTracker = new StatsTracker();
