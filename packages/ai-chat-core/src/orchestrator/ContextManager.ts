/**
 * Context Manager - each room's conversation as the models see it: a
 * sliding window of recent messages per room, plus a rolling digest of what
 * scrolled out of it.
 *
 * The room is the isolation boundary. Messages are stored per room, so one
 * room's history never reaches another room's prompts and a busy main room
 * never evicts a private chat's messages.
 */

import {
  IContextManager,
  ContextMessage,
  ContextManagerConfig,
} from "@/types/orchestrator.js";
import { normalizeRoomId } from "@ai-chat/ai-configs";
import { CONVERSATION_DIGEST } from "./constants.js";
import type { MessageSender } from "@/utils/orchestrator/aiLookup.js";
import { excerptForQuote } from "@/utils/orchestrator/responseUtils.js";
import { formatDateTime } from "@/utils/orchestrator/timestamps.js";
import { normalizeAlias, parseMentions } from "@/utils/stringUtils.js";

/**
 * Who wrote a digest line, so the roster can tell which AIs have spoken even
 * after their messages left the window.
 */
export type DigestSpeaker = MessageSender;

type DigestEntry = { line: string; speaker: DigestSpeaker };

/** Messages a context read returns when the caller names no limit. */
const DEFAULT_CONTEXT_LIMIT = 50;

export class ContextManager implements IContextManager {
  /** Each room's window, oldest first, keyed by normalized room id. */
  private rooms: Map<string, ContextMessage[]> = new Map();
  private config: ContextManagerConfig;
  /**
   * One-liners of messages evicted from the window, per room - see
   * getConversationDigest.
   */
  private digestsByRoom: Map<string, DigestEntry[]> = new Map();
  /** When each room was last cleared - see wasClearedSince. */
  private clearedAtByRoom: Map<string, number> = new Map();

  constructor(maxMessages = 100) {
    this.config = { maxMessages };
  }

  /**
   * Add a message to its room's window, evicting the room's oldest message
   * into the digest when the window is full. Returns the stored copy, with
   * its room, prompt role and parsed @mentions filled in.
   */
  addMessage(message: ContextMessage): ContextMessage {
    const { mentions, normalized } = parseMentions(message.content);

    const room = normalizeRoomId(message.roomId);
    const displayName = message.displayName || message.sender;
    const alias = message.alias || displayName;
    const normalizedAlias =
      message.normalizedAlias || normalizeAlias(alias ?? "");

    const contextMessage: ContextMessage = {
      roomId: room,
      role: message.senderType === "user" ? "user" : "assistant",
      content: message.content,
      timestamp: message.timestamp,
      sender: message.sender,
      senderType: message.senderType,
      displayName,
      alias,
      normalizedAlias,
      aiId: message.aiId,
      providerKey: message.providerKey,
      modelKey: message.modelKey,
      mentions,
      mentionsNormalized: this.withQuotedAuthor(normalized, message, room),
      replyToMessageId: message.replyToMessageId,
      replyToSender: message.replyToSender,
      replyToExcerpt: message.replyToExcerpt,
      id: message.id,
    };

    const window = this.windowFor(room);
    if (window.length >= this.config.maxMessages) {
      const evicted = window.shift();
      if (evicted) this.addToDigest(evicted);
    }
    window.push(contextMessage);
    return contextMessage;
  }

  /**
   * A person quote-replying to a model asks that model to answer, as an
   * @mention would. Only people: an AI's answer quotes the message that
   * asked for it, so counting that as a mention would bounce two models
   * back and forth.
   */
  private withQuotedAuthor(
    mentions: string[],
    message: ContextMessage,
    roomId: string,
  ): string[] {
    if (message.senderType !== "user" || !message.replyToMessageId) {
      return mentions;
    }
    const quoted = this.findMessage(roomId, message.replyToMessageId);
    const alias =
      quoted?.senderType === "ai" ? quoted.normalizedAlias : undefined;
    return alias && !mentions.includes(alias) ? [...mentions, alias] : mentions;
  }

  /** A message still in the room's window, by id. */
  findMessage(
    roomId: string | undefined,
    messageId: string,
  ): ContextMessage | undefined {
    return this.messagesFor(roomId).find(({ id }) => id === messageId);
  }

  /** Fold an evicted message into the rolling digest, dropping the oldest
   *  digest lines once the cap is reached. */
  private addToDigest(message: ContextMessage): void {
    const speaker = message.displayName || message.sender || "Someone";
    const excerpt = excerptForQuote(
      message.content,
      CONVERSATION_DIGEST.EXCERPT_LENGTH,
    );
    if (!excerpt) return;

    const room = normalizeRoomId(message.roomId);
    const digest = this.digestsByRoom.get(room) ?? [];
    // The send time is what tells a model this line is old news
    const sentAt = formatDateTime(message.timestamp);
    digest.push({
      line: `${sentAt ? `[${sentAt}] ` : ""}${speaker}: ${excerpt}`,
      speaker: {
        aiId: message.aiId,
        alias: message.alias,
        displayName: message.displayName,
        modelKey: message.modelKey,
        normalizedAlias: message.normalizedAlias,
        providerKey: message.providerKey,
        sender: message.sender,
        senderType: message.senderType,
      },
    });
    if (digest.length > CONVERSATION_DIGEST.MAX_ENTRIES) {
      digest.shift();
    }
    this.digestsByRoom.set(room, digest);
  }

  /**
   * Rolling summary of messages that scrolled out of the context window,
   * oldest first. Empty string until the window has overflowed.
   * Scoped to a room when one is given.
   */
  getConversationDigest(roomId?: string): string {
    return this.digestEntries(roomId)
      .map(({ line }) => line)
      .join("\n");
  }

  /**
   * Speakers of the lines still in the digest, oldest first (one per line).
   * Scoped to a room when one is given, like getConversationDigest.
   */
  getDigestSpeakers(roomId?: string): DigestSpeaker[] {
    return this.digestEntries(roomId).map(({ speaker }) => speaker);
  }

  private digestEntries(roomId?: string): DigestEntry[] {
    if (roomId === undefined) {
      return Array.from(this.digestsByRoom.values()).flat();
    }
    return this.digestsByRoom.get(normalizeRoomId(roomId)) ?? [];
  }

  /**
   * Copy one room's messages and digest into another, retagged with the new
   * room, unless the target already has messages. Returns how many were
   * copied. The source already fits the per-room window, so nothing is
   * evicted.
   */
  copyRoom(fromRoomId: string, toRoomId: string): number {
    const from = normalizeRoomId(fromRoomId);
    const to = normalizeRoomId(toRoomId);
    if (from === to || this.messagesFor(to).length > 0) return 0;

    const copies = this.messagesFor(from).map((message) => ({
      ...message,
      roomId: to,
    }));
    this.rooms.set(to, copies);

    const digest = this.digestsByRoom.get(from);
    if (digest?.length) this.digestsByRoom.set(to, [...digest]);
    return copies.length;
  }

  /**
   * The latest `limit` messages, oldest first. Scoped to a room when one is
   * given; omitting roomId returns messages from every room, which is what
   * the single-room CLI wants.
   */
  getContext(limit = DEFAULT_CONTEXT_LIMIT, roomId?: string): ContextMessage[] {
    const pool =
      roomId === undefined
        ? [...this.rooms.values()].flat()
        : this.messagesFor(roomId);
    return pool.slice(-limit);
  }

  /** Same as getContext; the name the server, CLI and tests use. */
  getContextForAI(
    limit = DEFAULT_CONTEXT_LIMIT,
    roomId?: string,
  ): ContextMessage[] {
    return this.getContext(limit, roomId);
  }

  /** The room's newest message, or null for an empty room. */
  getLastMessage(roomId?: string): ContextMessage | null {
    return this.messagesFor(roomId).at(-1) ?? null;
  }

  clear(): void {
    this.rooms.clear();
    this.digestsByRoom.clear();
    this.clearedAtByRoom.clear();
  }

  /** Forget one room's messages and digest; other rooms keep theirs. */
  clearRoom(roomId?: string): void {
    const room = normalizeRoomId(roomId);
    this.rooms.delete(room);
    this.digestsByRoom.delete(room);
    this.clearedAtByRoom.set(room, Date.now());
  }

  /**
   * Whether the room was cleared at or after `since` (ms epoch). A reply
   * that started generating before a clear answers a conversation that no
   * longer exists.
   */
  wasClearedSince(roomId: string | undefined, since: number): boolean {
    return (this.clearedAtByRoom.get(normalizeRoomId(roomId)) ?? 0) >= since;
  }

  /** Messages held across every room. */
  size(): number {
    let total = 0;
    this.rooms.forEach((window) => {
      total += window.length;
    });
    return total;
  }

  getConfig(): ContextManagerConfig {
    return { ...this.config };
  }

  private messagesFor(roomId: string | undefined): ContextMessage[] {
    return this.rooms.get(normalizeRoomId(roomId)) ?? [];
  }

  private windowFor(room: string): ContextMessage[] {
    const existing = this.rooms.get(room);
    if (existing) return existing;
    const window: ContextMessage[] = [];
    this.rooms.set(room, window);
    return window;
  }
}
