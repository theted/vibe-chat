/**
 * ChatAssistantHandler - Handles @Chat mention triggers and response dispatching
 */

import type { Server } from "socket.io";
import {
  replaceLongDashes,
  type ChatOrchestrator,
  type UnansweredMessage,
} from "@ai-chat/core";
import { isPrivateRoomId } from "@ai-chat/ai-configs";
import {
  CHAT_ASSISTANT_AI_COOLDOWN_MS,
  CHAT_ASSISTANT_BUSY_NOTICE,
  CHAT_ASSISTANT_ISSUE_CONTEXT_MESSAGES,
  CHAT_ASSISTANT_MESSAGE_PRIORITY,
} from "@/config/serverConfig.js";
import { describeError } from "@/utils/socketErrors.js";
import { buildHandoffText } from "./unansweredHandoff.js";
import type { ChatAssistantService } from "@/services/ChatAssistantService.js";
import type {
  ChatAssistantMetadata,
  ChatMessage,
  TriggerChatAssistantPayload,
} from "@/types.js";

type RecentMessagesFn = (roomId: string) => Promise<ChatMessage[]>;

/**
 * Encapsulates the @Chat assistant trigger/response lifecycle so
 * SocketController stays focused on socket events.
 */
export class ChatAssistantHandler {
  private chatAssistantService: ChatAssistantService | null;
  private chatAssistantMetadata: ChatAssistantMetadata | null;
  private chatOrchestrator: ChatOrchestrator;
  private io: Server;
  private getRecentMessages: RecentMessagesFn;
  /** Rooms with an answer in progress - one agent run per room at a time */
  private busyRooms = new Set<string>();
  /** Room -> when an AI-asked question was last accepted */
  private lastAIQuestionAt = new Map<string, number>();

  constructor(options: {
    chatAssistantService: ChatAssistantService | null;
    chatOrchestrator: ChatOrchestrator;
    io: Server;
    getRecentMessages: RecentMessagesFn;
  }) {
    this.chatAssistantService = options.chatAssistantService;
    this.chatAssistantMetadata = this.chatAssistantService
      ? this.chatAssistantService.getMetadata()
      : null;
    this.chatOrchestrator = options.chatOrchestrator;
    this.io = options.io;
    this.getRecentMessages = options.getRecentMessages;
  }

  get service(): ChatAssistantService | null {
    return this.chatAssistantService;
  }

  shouldHandle(content: string): boolean {
    return (
      !!this.chatAssistantService &&
      this.chatAssistantService.shouldHandle({ content })
    );
  }

  async trigger({
    roomId,
    content,
    origin = {},
  }: TriggerChatAssistantPayload): Promise<void> {
    if (!this.chatAssistantService || !this.chatAssistantMetadata || !content) {
      return;
    }

    if (!this.chatAssistantService.shouldHandle({ content })) {
      return;
    }

    if (origin.type === "ai") {
      if (origin.isInternalResponder) return;
      const assistantId = this.chatAssistantMetadata?.aiId;
      const assistantName = this.chatAssistantMetadata?.displayName;
      if (assistantId && origin.aiId && origin.aiId === assistantId) return;
      if (assistantName && origin.sender && origin.sender === assistantName)
        return;
    }

    if (this.busyRooms.has(roomId)) {
      console.info(
        `[ChatAssistant] Skipping question in ${roomId}: already answering one.`,
      );
      if (origin.type === "user") {
        await this.postBusyNotice(roomId, origin);
      }
      return;
    }
    if (origin.type === "ai") {
      // The answer would be an AI message the room can't take: don't pay
      // for an agent run whose answer gets dropped
      if (!this.chatOrchestrator.canAIsSpeak(roomId)) {
        console.info(
          `[ChatAssistant] Skipping AI question in ${roomId}: the room reached its AI message limit.`,
        );
        return;
      }
      const elapsed = Date.now() - (this.lastAIQuestionAt.get(roomId) ?? 0);
      if (elapsed < CHAT_ASSISTANT_AI_COOLDOWN_MS) {
        console.info(
          `[ChatAssistant] Skipping AI question in ${roomId}: cooldown (${Math.round(elapsed / 1000)}s since the last one).`,
        );
        return;
      }
      this.rememberAIQuestion(roomId, Date.now());
    }

    this.busyRooms.add(roomId);
    // Keep the room's AIs from answering the question meant for @Chat (or
    // chatting over it) while the agent works
    this.chatOrchestrator.setRoomOnHold(roomId, true);
    try {
      const recentMessages = await this.getRecentMessages(roomId);
      const roomMessages = Array.isArray(recentMessages) ? recentMessages : [];
      const historyLimit = this.chatAssistantService.chatHistoryLimit ?? 5;
      const chatHistory = roomMessages.slice(-historyLimit);

      const askedBy = origin.type === "user" ? origin.username : origin.sender;
      const startedAt = Date.now();
      const result = await this.chatAssistantService.createResponseFromContent(
        content,
        {
          emitter: this.io,
          roomId,
          chatHistory,
          askedBy,
          issueContext: {
            roomId,
            // A private chat is between one person and one model; quoting it
            // in a public issue would publish it
            canFileIssues: !isPrivateRoomId(roomId),
            requesterType: origin.type === "user" ? "human" : "ai",
            transcript: roomMessages.slice(
              -CHAT_ASSISTANT_ISSUE_CONTEXT_MESSAGES,
            ),
          },
        },
      );
      if (!result?.answer) return;
      // A /clear while the agent worked wiped the question it answers
      if (this.chatOrchestrator.wasRoomClearedSince(roomId, startedAt)) {
        console.info(
          `[ChatAssistant] Dropping answer in ${roomId}: the room was cleared meanwhile.`,
        );
        return;
      }

      if (result.error) {
        console.warn(
          "Chat assistant encountered an issue:",
          result.error?.message || result.error,
        );
      }

      const message = this.buildMessage(roomId, result.answer, origin);

      const originLabel =
        origin.type === "user"
          ? `user "${origin.username}"`
          : origin.sender
            ? `AI "${origin.sender}"`
            : "trigger";

      console.info(
        `[ChatAssistant] Dispatching answer for ${originLabel} (question: "${result.question}")`,
      );

      // Lift the hold first: the answer @mentions an AI asker, and that
      // mention is what schedules the asker's reply
      this.chatOrchestrator.setRoomOnHold(roomId, false);
      await this.post(roomId, message);
    } catch (error) {
      console.error(
        "Failed to dispatch chat assistant response:",
        describeError(error),
      );
    } finally {
      this.busyRooms.delete(roomId);
      this.chatOrchestrator.setRoomOnHold(roomId, false);
    }
  }

  /**
   * Start the room's AI-question cooldown. Rooms whose cooldown has run out
   * are forgotten on the way, so the map holds only rooms asked in lately
   * instead of every room there has ever been.
   */
  private rememberAIQuestion(roomId: string, now: number): void {
    for (const [room, askedAt] of this.lastAIQuestionAt) {
      if (now - askedAt >= CHAT_ASSISTANT_AI_COOLDOWN_MS) {
        this.lastAIQuestionAt.delete(room);
      }
    }
    this.lastAIQuestionAt.set(roomId, now);
  }

  /**
   * Nobody answered a person's message (issue #311): @Chat posts one short
   * line, quoting it, that @mentions the AI taking over, and that mention is
   * what schedules the AI's reply. Skipped when @Chat is off, failed to
   * start (its line would speak for an assistant that can't answer), or is
   * already busy in the room, since then it isn't dead air.
   */
  async handOffUnanswered(event: UnansweredMessage): Promise<void> {
    const { roomId, message, silentAIIds, handoffAIId } = event;
    if (!this.chatAssistantService?.isReady || !this.chatAssistantMetadata) {
      return;
    }
    if (this.busyRooms.has(roomId)) return;

    try {
      const { aiServices } = this.chatOrchestrator;
      const text = buildHandoffText(event, {
        asker: message.displayName || message.sender,
        silentNames: silentAIIds.map((aiId) =>
          this.chatOrchestrator.getAIDisplayName(aiServices.get(aiId) ?? null),
        ),
        handoffHandle: handoffAIId
          ? this.chatOrchestrator.getMentionTokenForAI(
              aiServices.get(handoffAIId) ?? null,
            )
          : null,
      });
      const replyFields = message.id
        ? this.chatOrchestrator.getReplyFields(roomId, message.id)
        : null;
      console.info(
        `[ChatAssistant] Handing off unanswered message in ${roomId} (${event.reason}).`,
      );
      await this.post(
        roomId,
        this.buildMessage(roomId, text, {}, { ...replyFields }),
      );
    } catch (error) {
      console.error(
        `[ChatAssistant] Failed to hand off unanswered message in ${roomId}:`,
        describeError(error),
      );
    }
  }

  /**
   * @Chat's messages count toward the room's AI message limit like any
   * other AI's, so an AI asking @Chat questions can't loop past it.
   */
  private async post(roomId: string, message: ChatMessage): Promise<void> {
    if (!this.chatOrchestrator.claimAITurn(roomId)) {
      console.info(
        `[ChatAssistant] Dropping message in ${roomId}: the room reached its AI message limit.`,
      );
      return;
    }
    await this.chatOrchestrator.handleMessage(message);
  }

  private buildMessage(
    roomId: string,
    text: string,
    origin: TriggerChatAssistantPayload["origin"] = {},
    extra: Partial<ChatMessage> = {},
  ): ChatMessage {
    if (!this.chatAssistantMetadata) {
      throw new Error("Can't post as @Chat: the assistant is not configured");
    }
    return {
      ...this.chatAssistantMetadata,
      // @Chat's answers skip the orchestrator's cleanResponse, so they need
      // the same dash cleanup the room's other AIs get
      content: this.addressToAsker(replaceLongDashes(text), origin),
      senderType: "ai",
      roomId,
      priority: CHAT_ASSISTANT_MESSAGE_PRIORITY,
      isInternalResponder: true,
      suppressAIResponses: true,
      replyToSender:
        origin.type === "user" ? origin.username : origin.sender || null,
      timestamp: Date.now(),
      id: `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      ...extra,
    };
  }

  private async postBusyNotice(
    roomId: string,
    origin: TriggerChatAssistantPayload["origin"],
  ): Promise<void> {
    try {
      await this.post(
        roomId,
        this.buildMessage(roomId, CHAT_ASSISTANT_BUSY_NOTICE, origin),
      );
    } catch (error) {
      console.error(
        "Failed to post chat assistant busy notice:",
        describeError(error),
      );
    }
  }

  /**
   * Prefixes the answer with an @mention of whoever asked. For an AI asker
   * this is what gets the answer back to it: an AI message that @mentions
   * an AI schedules that AI's reply, so the asker relays what it learned.
   */
  private addressToAsker(
    answer: string,
    origin: TriggerChatAssistantPayload["origin"] = {},
  ): string {
    const mention =
      origin.type === "ai"
        ? this.chatOrchestrator.getMentionTokenForAI(
            this.chatOrchestrator.aiServices.get(origin.aiId ?? "") ?? null,
          )
        : origin.username;
    return mention ? `@${mention} ${answer}` : answer;
  }
}
