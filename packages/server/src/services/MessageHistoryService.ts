/**
 * Handles message persistence and retrieval from Redis
 */

import { DEFAULT_ROOM_ID } from "@ai-chat/ai-configs";
import type { ChatOrchestrator } from "@ai-chat/core";
import type { ChatMessage } from "@/types.js";
import { describeError } from "@/utils/socketErrors.js";
import { startTransaction, type RedisClient } from "./RedisClient.js";

type ContextManager = ChatOrchestrator["contextManager"];

type MessageHistoryOptions = {
  redisClient: RedisClient | null;
  recentMessageLimit?: number;
  messageTtlSeconds?: number;
};

const DEFAULT_RECENT_MESSAGE_LIMIT = 20;
const DEFAULT_MESSAGE_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

/**
 * Service for storing and retrieving chat message history from Redis
 */
export class MessageHistoryService {
  private redisClient: RedisClient | null;
  private recentMessageLimit: number;
  private messageTtlSeconds: number;

  constructor(options: MessageHistoryOptions) {
    this.redisClient = options.redisClient;
    this.recentMessageLimit =
      options.recentMessageLimit ?? DEFAULT_RECENT_MESSAGE_LIMIT;
    this.messageTtlSeconds =
      options.messageTtlSeconds ?? DEFAULT_MESSAGE_TTL_SECONDS;
  }

  /**
   * Generate Redis key for room messages
   */
  getRoomMessageKey(roomId = DEFAULT_ROOM_ID): string {
    return `ai-chat:rooms:${roomId}:messages`;
  }

  /**
   * Store a message in Redis history
   */
  async storeMessage(
    roomId = DEFAULT_ROOM_ID,
    message: ChatMessage,
  ): Promise<void> {
    if (!this.redisClient) return;

    const storedMessage = {
      ...message,
      roomId,
      timestamp: message.timestamp || Date.now(),
      storedAt: Date.now(),
    };

    try {
      await this.push(this.redisClient, roomId, [
        JSON.stringify(storedMessage),
      ]);
    } catch (error) {
      console.warn("Failed to store message in Redis:", describeError(error));
    }
  }

  /**
   * Get recent messages from Redis or fallback to orchestrator context
   */
  async getRecentMessages(
    roomId = DEFAULT_ROOM_ID,
    contextManager?: ContextManager,
  ): Promise<ChatMessage[]> {
    if (!this.redisClient) {
      return this.getContextMessages(roomId, contextManager);
    }

    try {
      const messages = await this.readEntries(this.redisClient, roomId);
      return messages
        .map((message) => ({
          ...message,
          timestamp: message.timestamp || message.storedAt || Date.now(),
          roomId: message.roomId || roomId,
        }))
        .reverse();
    } catch (error) {
      console.warn(
        "Failed to load recent messages from Redis:",
        describeError(error),
      );
      return [];
    }
  }

  /**
   * Seed an empty room's history with another room's, retagged with the new
   * room - a private chat that gains or loses a model moves to a new room id,
   * and the transcript should come along. A room that already has history
   * keeps it. Returns how many messages were copied.
   */
  async copyRoomHistory(fromRoomId: string, toRoomId: string): Promise<number> {
    if (!this.redisClient || fromRoomId === toRoomId) return 0;

    try {
      const toKey = this.getRoomMessageKey(toRoomId);
      const existing = await this.redisClient.lRange(toKey, 0, 0);
      if (existing.length > 0) return 0;

      const messages = await this.readEntries(this.redisClient, fromRoomId);
      if (messages.length === 0) return 0;

      // Push oldest first so the newest message ends up at the head again
      await this.push(
        this.redisClient,
        toRoomId,
        messages
          .map((message) => JSON.stringify({ ...message, roomId: toRoomId }))
          .reverse(),
      );
      return messages.length;
    } catch (error) {
      console.warn(
        `Failed to copy message history from ${fromRoomId} to ${toRoomId}:`,
        describeError(error),
      );
      return 0;
    }
  }

  /**
   * Delete a room's stored history (/clear). Throws when Redis refuses, so
   * the caller never announces a clear that the next page load would undo.
   */
  async clearRoom(roomId = DEFAULT_ROOM_ID): Promise<void> {
    if (!this.redisClient) return;
    await this.redisClient.del(this.getRoomMessageKey(roomId));
  }

  /** A room's stored messages, newest first; unreadable entries are skipped. */
  private async readEntries(
    client: RedisClient,
    roomId: string,
  ): Promise<ChatMessage[]> {
    const entries = await client.lRange(
      this.getRoomMessageKey(roomId),
      0,
      this.recentMessageLimit - 1,
    );
    return entries.flatMap((entry) => {
      try {
        const parsed = JSON.parse(entry) as ChatMessage | null;
        return parsed ? [parsed] : [];
      } catch {
        return [];
      }
    });
  }

  /** Put entries at the head of a room's list, then trim and renew it. */
  private async push(
    client: RedisClient,
    roomId: string,
    entries: string[],
  ): Promise<void> {
    const key = this.getRoomMessageKey(roomId);
    const transaction = startTransaction(client);
    entries.forEach((entry) => transaction.lPush(key, entry));
    await transaction
      .lTrim(key, 0, this.recentMessageLimit - 1)
      .expire(key, this.messageTtlSeconds)
      .exec();
  }

  /** Without Redis, the orchestrator's in-memory context stands in. */
  private getContextMessages(
    roomId: string,
    contextManager?: ContextManager,
  ): ChatMessage[] {
    if (!contextManager) return [];

    return contextManager
      .getContext(this.recentMessageLimit, roomId)
      .map((entry) => {
        const sender = entry.sender || "unknown";
        return {
          id:
            entry.id ||
            `ctx-${entry.timestamp || Date.now()}-${Math.random().toString(16).slice(2)}`,
          sender,
          displayName: entry.displayName || sender,
          alias: entry.alias || sender,
          normalizedAlias: entry.normalizedAlias,
          content: entry.content,
          senderType: entry.senderType || "user",
          timestamp: entry.timestamp || Date.now(),
          roomId,
        } as ChatMessage;
      });
  }
}
