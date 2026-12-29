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
import type { ChatAssistantMetadata, ChatMessage } from "@/types.js";

/** Whoever asked @Chat: a person in the room or one of its AIs. */
type Asker =
  | { type: "user"; username: string }
  | { type: "ai"; sender?: string; aiId?: string };

type AssistantQuestion = {
  roomId: string;
  content: string;
  origin: Asker;
};

const getAskerName = (asker: Asker): string | undefined =>
  asker.type === "user" ? asker.username : asker.sender;

/**
 * Encapsulates the @Chat assistant trigger/response lifecycle. Exists only
 * when the server has an assistant: without one, the socket handlers' context
 * holds null in its place.
 */
export class ChatAssistantHandler {
  private service: ChatAssistantService;
  private metadata: ChatAssistantMetadata;
  private chatOrchestrator: ChatOrchestrator;
  private io: Server;
  private getRecentMessages: (roomId: string) => Promise<ChatMessage[]>;
  /** Rooms with an answer in progress - one agent run per room at a time */
  private busyRooms = new Set<string>();
  /** Room -> when an AI-asked question was last accepted */
  private lastAIQuestionAt = new Map<string, number>();

  constructor(options: {
    chatAssistantService: ChatAssistantService;
    chatOrchestrator: ChatOrchestrator;
    io: Server;
    getRecentMessages: (roomId: string) => Promise<ChatMessage[]>;
  }) {
    this.service = options.chatAssistantService;
    this.metadata = this.service.getMetadata();
    this.chatOrchestrator = options.chatOrchestrator;
    this.io = options.io;
    this.getRecentMessages = options.getRecentMessages;
  }

  shouldHandle(content: string): boolean {
    return this.service.shouldHandle({ content });
  }

  /**
   * Answer a message that mentions @Chat; any other message is ignored.
   * Never throws: a failed answer is logged and the room stays usable.
   */
  async trigger(question: AssistantQuestion): Promise<void> {
    const { roomId, content, origin } = question;
    if (!this.shouldHandle(content)) return;

    try {
      if (this.busyRooms.has(roomId)) {
        console.info(
          `[ChatAssistant] Skipping question in ${roomId}: already answering one.`,
        );
        if (origin.type === "user") {
          await this.reply(roomId, origin, CHAT_ASSISTANT_BUSY_NOTICE);
        }
        return;
      }
      if (origin.type === "ai" && !this.acceptAIQuestion(roomId)) return;
      await this.answer(question);
    } catch (error) {
      console.error(
        "Failed to dispatch chat assistant response:",
        describeError(error),
      );
    }
  }

  /**
   * Nobody answered a person's message (issue #311): @Chat posts one short
   * line, quoting it, that @mentions the AI taking over, and that mention is
   * what schedules the AI's reply. Skipped when @Chat failed to start (its
   * line would speak for an assistant that can't answer), or is already busy
   * in the room, since then it isn't dead air.
   */
  async handOffUnanswered(event: UnansweredMessage): Promise<void> {
    const { roomId, message, silentAIIds, handoffAIId } = event;
    if (!this.service.isReady || this.busyRooms.has(roomId)) return;

    try {
      const { aiServices } = this.chatOrchestrator;
      const text = buildHandoffText(event, {
        asker: message.displayName || message.sender,
        silentNames: silentAIIds.map((aiId) =>
          this.chatOrchestrator.getAIDisplayName(aiServices.get(aiId) ?? null),
        ),
        handoffHandle: this.getHandle(handoffAIId),
      });
      const replyFields = message.id
        ? this.chatOrchestrator.getReplyFields(roomId, message.id)
        : null;
      console.info(
        `[ChatAssistant] Handing off unanswered message in ${roomId} (${event.reason}).`,
      );
      await this.post(roomId, {
        content: replaceLongDashes(text),
        ...replyFields,
      });
    } catch (error) {
      console.error(
        `[ChatAssistant] Failed to hand off unanswered message in ${roomId}:`,
        describeError(error),
      );
    }
  }

  /** Whether an AI may ask now. Accepting starts the room's cooldown. */
  private acceptAIQuestion(roomId: string): boolean {
    // The answer would be an AI message the room can't take: don't pay
    // for an agent run whose answer gets dropped
    if (!this.chatOrchestrator.canAIsSpeak(roomId)) {
      console.info(
        `[ChatAssistant] Skipping AI question in ${roomId}: the room reached its AI message limit.`,
      );
      return false;
    }

    const now = Date.now();
    const elapsed = now - (this.lastAIQuestionAt.get(roomId) ?? 0);
    if (elapsed < CHAT_ASSISTANT_AI_COOLDOWN_MS) {
      console.info(
        `[ChatAssistant] Skipping AI question in ${roomId}: cooldown (${Math.round(elapsed / 1000)}s since the last one).`,
      );
      return false;
    }

    // Forget rooms whose cooldown has run out, so the map holds only rooms
    // asked in lately instead of every room there has ever been
    for (const [room, askedAt] of this.lastAIQuestionAt) {
      if (now - askedAt >= CHAT_ASSISTANT_AI_COOLDOWN_MS) {
        this.lastAIQuestionAt.delete(room);
      }
    }
    this.lastAIQuestionAt.set(roomId, now);
    return true;
  }

  private async answer(question: AssistantQuestion): Promise<void> {
    const { roomId, origin } = question;
    this.busyRooms.add(roomId);
    // Keep the room's AIs from answering the question meant for @Chat (or
    // chatting over it) while the agent works
    this.chatOrchestrator.setRoomOnHold(roomId, true);
    try {
      const text = await this.runAgent(question);
      if (!text) return;
      // Lift the hold first: the answer @mentions an AI asker, and that
      // mention is what schedules the asker's reply
      this.chatOrchestrator.setRoomOnHold(roomId, false);
      await this.reply(roomId, origin, text);
    } finally {
      this.busyRooms.delete(roomId);
      this.chatOrchestrator.setRoomOnHold(roomId, false);
    }
  }

  /** The agent's answer, or null when there is none worth posting. */
  private async runAgent({
    roomId,
    content,
    origin,
  }: AssistantQuestion): Promise<string | null> {
    // Before loading the history: a /clear while it loads counts too
    const startedAt = Date.now();
    const roomMessages = await this.getRecentMessages(roomId);
    const askedBy = getAskerName(origin);
    const result = await this.service.createResponseFromContent(content, {
      emitter: this.io,
      roomId,
      chatHistory: roomMessages.slice(-this.service.chatHistoryLimit),
      askedBy,
      issueContext: {
        roomId,
        // A private chat is between one person and one model; quoting it
        // in a public issue would publish it
        canFileIssues: !isPrivateRoomId(roomId),
        requesterType: origin.type === "user" ? "human" : "ai",
        transcript: roomMessages.slice(-CHAT_ASSISTANT_ISSUE_CONTEXT_MESSAGES),
      },
    });
    if (!result?.answer) return null;

    // A /clear while the agent worked wiped the question it answers
    if (this.chatOrchestrator.wasRoomClearedSince(roomId, startedAt)) {
      console.info(
        `[ChatAssistant] Dropping answer in ${roomId}: the room was cleared meanwhile.`,
      );
      return null;
    }
    if (result.error) {
      console.warn(
        "Chat assistant encountered an issue:",
        describeError(result.error),
      );
    }
    console.info(
      `[ChatAssistant] Dispatching answer for ${origin.type} "${askedBy}" (question: "${result.question}")`,
    );
    return result.answer;
  }

  /**
   * Post a line that @mentions whoever asked. For an AI asker this is what
   * gets the answer back to it: an AI message that @mentions an AI schedules
   * that AI's reply, so the asker relays what it learned.
   */
  private reply(roomId: string, asker: Asker, text: string): Promise<void> {
    const handle =
      asker.type === "user" ? asker.username : this.getHandle(asker.aiId);
    const answer = replaceLongDashes(text);
    return this.post(roomId, {
      content: handle ? `@${handle} ${answer}` : answer,
      replyToSender: getAskerName(asker) || null,
    });
  }

  /**
   * @Chat's messages count toward the room's AI message limit like any
   * other AI's, so an AI asking @Chat questions can't loop past it. They skip
   * the orchestrator's cleanResponse, so callers give them the same dash
   * cleanup the room's other AIs get.
   */
  private async post(
    roomId: string,
    fields: Pick<ChatMessage, "content"> & Partial<ChatMessage>,
  ): Promise<void> {
    if (!this.chatOrchestrator.claimAITurn(roomId)) {
      console.info(
        `[ChatAssistant] Dropping message in ${roomId}: the room reached its AI message limit.`,
      );
      return;
    }
    await this.chatOrchestrator.handleMessage({
      ...this.metadata,
      senderType: "ai",
      roomId,
      priority: CHAT_ASSISTANT_MESSAGE_PRIORITY,
      isInternalResponder: true,
      suppressAIResponses: true,
      replyToSender: null,
      timestamp: Date.now(),
      id: `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      ...fields,
    });
  }

  /** The handle (without "@") that mentions an AI, or null if it isn't loaded. */
  private getHandle(aiId: string | null | undefined): string | null {
    const ai = aiId ? this.chatOrchestrator.aiServices.get(aiId) : null;
    return this.chatOrchestrator.getMentionTokenForAI(ai ?? null);
  }
}
