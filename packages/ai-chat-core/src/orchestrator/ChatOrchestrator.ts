/**
 * Chat Orchestrator - Manages multi-AI conversations.
 *
 * A message's way through:
 * 1. addMessage() queues it on the MessageBroker, which hands messages to
 *    handleMessage() one at a time, people's first.
 * 2. handleMessage() stores it in its room's ContextManager window. A
 *    person's message gives the room a fresh AI budget and has the
 *    ResponseScheduler pick who answers and when; an AI's message summons
 *    whoever it @mentions. Then "message-broadcast" is emitted.
 * 3. Each scheduled reply waits in the ResponseQueue until it is due and a
 *    concurrency slot is free.
 * 4. The ResponseGenerator writes the reply, claims one message of the
 *    room's budget (AIStreakTracker; a room at its limit drops the reply)
 *    and posts it through addMessage(), back at step 1.
 * On the side, BackgroundConversationLoop starts rounds of its own in the
 * main room, and UnansweredWatch reports a person's message nobody answered.
 *
 * Events: "message-broadcast", "ai-generating-start", "ai-generating-stop",
 * "ai-response", "ai-error", "ai-status-changed", "ais-sleeping",
 * "ais-awakened", "message-unanswered" and "error".
 */

import { EventEmitter } from "events";
import {
  DEFAULT_ROOM_ID,
  isPrivateRoomId,
  normalizeRoomId,
} from "@ai-chat/ai-configs";
import { AIRegistry } from "./AIRegistry.js";
import { AIStreakTracker, type RoomAIStatus } from "./AIStreakTracker.js";
import type { AIInitConfig, ModelInitResult } from "./AIRegistry.js";
import { ContextManager } from "./ContextManager.js";
import { MessageBroker } from "./MessageBroker.js";
import { PromptLog, type PromptRecord } from "./PromptLog.js";
import { ResponseQueue } from "./ResponseQueue.js";
import type { GenerateResponseOptions } from "./ResponseQueue.js";
import { RoomScope } from "./RoomScope.js";
import { ResponseScheduler } from "./ResponseScheduler.js";
import { ResponseGenerator } from "./ResponseGenerator.js";
import { BackgroundConversationLoop } from "./BackgroundConversationLoop.js";
import { UnansweredWatch } from "./UnansweredWatch.js";
import {
  resolveOrchestratorOptions,
  type ChatOrchestratorOptions,
} from "./orchestratorOptions.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import {
  findAIByNormalizedAlias,
  getAIDisplayName,
  getMentionTokenForAI,
  OrchestratorAIService,
} from "@/utils/orchestrator/aiLookup.js";
import type { ChatAssistantPromptInfo } from "@/utils/orchestrator/promptBuilder.js";
import {
  toReplyFields,
  type ReplyFields,
} from "@/utils/orchestrator/quoteReplies.js";
import { describeUnanswered } from "@/utils/orchestrator/unanswered.js";
import { getEnvFlag, parseBooleanEnvFlag } from "@/utils/stringUtils.js";

/** What the server's @Chat can do, set once it starts (see setChatAssistant). */
type ChatAssistantCapabilities = {
  canFileIssues: boolean;
  canReadCode?: boolean;
};

/**
 * Orchestrates multi-AI conversations and background scheduling.
 */
export class ChatOrchestrator extends EventEmitter {
  /** Each room's conversation. The CLI swaps in a manager of its own. */
  contextManager: ContextManager;
  /** When an AI last posted in the default room (drives background chatter). */
  lastAIMessageTime = 0;
  private readonly registry = new AIRegistry();
  private readonly messageBroker = new MessageBroker();
  private readonly roomScope = new RoomScope();
  private readonly promptLog = new PromptLog();
  private readonly streak: AIStreakTracker;
  private readonly responseQueue: ResponseQueue;
  private readonly scheduler: ResponseScheduler;
  private readonly generator: ResponseGenerator;
  private readonly backgroundLoop: BackgroundConversationLoop;
  private readonly unanswered: UnansweredWatch;
  /** Set by the server once @Chat is running; null means no @Chat. */
  private chatAssistant: ChatAssistantCapabilities | null = null;

  constructor(options: ChatOrchestratorOptions = {}) {
    super();
    const { maxMessages, maxAIMessages, maxConcurrentResponses, delays } =
      resolveOrchestratorOptions(options);
    const isVerbose =
      options.verboseContextLogging ??
      parseBooleanEnvFlag(getEnvFlag("AI_CHAT_VERBOSE_CONTEXT"));
    const { registry, roomScope } = this;

    this.contextManager = new ContextManager(maxMessages);
    const streak = new AIStreakTracker(maxAIMessages, {
      onSleep: (roomId, reason) =>
        this.emit("ais-sleeping", { roomId, reason }),
      onWake: (roomId) => this.emit("ais-awakened", { roomId }),
      onChange: (status) => this.emit("ai-status-changed", status),
    });
    this.streak = streak;

    this.responseQueue = new ResponseQueue({
      maxConcurrent: maxConcurrentResponses,
      // A room that hit its limit since scheduling drops what it had queued
      canDispatch: ({ roomId }) => streak.canSpeak(roomId),
      onDispatch: (aiId, roomId, isUserResponse, opts) =>
        this.generateAIResponse(aiId, roomId, isUserResponse, opts),
    });

    this.scheduler = new ResponseScheduler({
      registry,
      roomScope,
      streak,
      queue: this.responseQueue,
      getLastMessage: (roomId) =>
        this.contextManager.getLastMessage(roomId) ?? undefined,
      delays,
    });

    this.generator = new ResponseGenerator({
      registry,
      contextManager: this.contextManager,
      emit: (event, payload) => this.emit(event, payload),
      enqueueMessage: (message) => this.addMessage(message),
      recordPrompt: (record) => this.promptLog.record(record),
      onResponseComplete: (roomId) =>
        this.responseQueue.onResponseComplete(roomId),
      canSpeak: (roomId) => streak.canSpeak(roomId),
      claimTurn: (roomId) => streak.claim(roomId),
      getFatigue: (roomId) => streak.getFatigue(roomId),
      isDirectOnly: (roomId) => roomScope.isDirectOnly(roomId),
      isPrivateGroup: (roomId) => roomScope.isPrivateGroup(roomId),
      getRoomAIs: (roomId) => this.getRoomAIs(roomId),
      getChatAssistantInfo: (roomId) => this.getChatAssistantInfo(roomId),
      isVerbose: () => isVerbose,
    });

    this.unanswered = new UnansweredWatch({
      quietMs: options.unansweredQuietMs,
      recheckMs: options.unansweredRecheckMs,
      isBusy: (roomId) => this.isRoomBusy(roomId),
      canSpeak: (roomId) => streak.canSpeak(roomId),
      onUnanswered: (roomId, message) => this.reportUnanswered(roomId, message),
    });

    // Background chatter only ever happens in the shared default room
    this.backgroundLoop = new BackgroundConversationLoop({
      delays,
      isAsleep: () => !streak.canSpeak(DEFAULT_ROOM_ID),
      hasActiveAIs: () => this.activeAIs.length > 0,
      getLastAIMessageTime: () => this.lastAIMessageTime,
      triggerBackgroundResponses: () =>
        this.scheduler.schedule(DEFAULT_ROOM_ID, false),
      triggerReopening: () =>
        this.scheduler.schedule(DEFAULT_ROOM_ID, false, { isReopening: true }),
    });

    this.messageBroker.on("message-ready", (message) => {
      this.handleMessage(message).catch((error) => {
        this.reportError(message, error);
      });
    });
    this.messageBroker.on("message-error", ({ message, error }) => {
      this.reportError(message, error);
    });
    this.backgroundLoop.start();
  }

  // --- AIs ---

  /** Live AI service map (mutated directly by some callers). */
  get aiServices(): Map<string, OrchestratorAIService> {
    return this.registry.services;
  }

  /** Ids of the AIs taking part, in registration order (a fresh copy). */
  get activeAIs(): string[] {
    return this.registry.activeIds;
  }

  async initializeAIs(
    aiConfigs: AIInitConfig[],
    options?: { skipHealthCheck?: boolean },
  ): Promise<ModelInitResult[]> {
    const skipHealthCheck =
      options?.skipHealthCheck ??
      parseBooleanEnvFlag(getEnvFlag("AI_CHAT_SKIP_HEALTHCHECK"));
    return this.registry.initialize(aiConfigs, { skipHealthCheck });
  }

  /**
   * Remove an AI service from the orchestrator (e.g. after a failed
   * background health check). Returns true if the service existed.
   */
  removeAI(aiId: string): boolean {
    this.responseQueue.removeWhere((response) => response.aiId === aiId);
    return this.registry.remove(aiId);
  }

  /** The AIs that may speak in a room: active, and on its allowlist if any. */
  private getRoomAIs(roomId: string): OrchestratorAIService[] {
    return this.roomScope
      .filter(roomId, this.activeAIs)
      .flatMap((aiId) => this.aiServices.get(aiId) ?? []);
  }

  // --- A message's way through ---

  /** Queue a message for handling; people's messages go first. */
  addMessage(message: ContextMessage) {
    this.messageBroker.enqueueMessage(message);
  }

  /**
   * Store a message, schedule the replies it calls for, and broadcast it.
   * The broker calls this for queued messages; the server calls it directly
   * for @Chat's answers.
   */
  async handleMessage(message: ContextMessage) {
    const stored = this.contextManager.addMessage(message);

    if (stored.senderType === "user") {
      this.handleUserMessage(stored, message.suppressAIResponses);
    } else if (stored.senderType === "ai") {
      this.handleAIMessage(stored);
    }

    this.emit("message-broadcast", { message, roomId: message.roomId });
  }

  /**
   * A person posted: the room gets a fresh AI budget, replies still queued
   * for older messages are dropped (the new round takes over), and a new
   * round is scheduled - unless @Chat is taking this one.
   */
  private handleUserMessage(
    message: ContextMessage,
    suppressAIResponses = false,
  ) {
    const roomId = normalizeRoomId(message.roomId);
    this.streak.recordHumanMessage(roomId);
    this.unanswered.watch(roomId, message);

    // Replies someone explicitly asked for (@mentions) survive
    this.responseQueue.removeWhere(
      (response) => response.roomId === roomId && !response.options.isMentioned,
    );

    if (suppressAIResponses) {
      console.info(
        "[ChatAssistant] Suppressing AI responses for this message (handled by @Chat).",
      );
      return;
    }

    this.scheduler.schedule(roomId, true, { trigger: message });
  }

  /** An AI posted: whoever it @mentioned answers it. */
  private handleAIMessage(message: ContextMessage) {
    const roomId = normalizeRoomId(message.roomId);
    this.unanswered.markAnswered(roomId);
    if (roomId === DEFAULT_ROOM_ID) {
      this.lastAIMessageTime = Date.now();
    }
    this.scheduler.scheduleMentionReplies(roomId, message);
  }

  /** Write and post one AI's reply now. The response queue's dispatch target. */
  async generateAIResponse(
    aiId: string,
    roomId: string,
    isUserResponse = true,
    options: GenerateResponseOptions = {},
  ) {
    return this.generator.generate(aiId, roomId, isUserResponse, options);
  }

  /**
   * A message could not be handled. Emitted as "error" for whoever listens;
   * EventEmitter throws on an "error" nobody listens for, so without a
   * listener it is logged instead.
   */
  private reportError(message: ContextMessage, error: unknown): void {
    if (this.listenerCount("error") > 0) {
      this.emit("error", { message, error });
      return;
    }
    console.error(
      `[Orchestrator] Failed to handle message ${message.id ?? "(no id)"}:`,
      error,
    );
  }

  /**
   * Whether a reply may still be on its way: queued, generating, "typing"
   * (an AI keeps isGenerating through the typing hold, after its queue slot
   * is freed), waiting in the broker, or held for @Chat. A room AI busy in
   * another room counts too; that only delays the check.
   */
  private isRoomBusy(roomId: string): boolean {
    if (this.roomScope.isOnHold(roomId)) return true;
    if (this.responseQueue.countForRoom(roomId) > 0) return true;
    if (this.messageBroker.getQueueStatus().queueLength > 0) return true;
    return this.getRoomAIs(roomId).some((ai) => ai.isGenerating);
  }

  /**
   * Nobody answered a person's message: tell the server who to hand it to.
   * Emits "message-unanswered" with an UnansweredMessage.
   */
  private reportUnanswered(roomId: string, message: ContextMessage) {
    const unanswered = describeUnanswered(
      roomId,
      message,
      this.getRoomAIs(roomId),
    );
    console.info(
      `[Orchestrator] Message ${message.id ?? "(no id)"} in ${roomId} went unanswered (${unanswered.reason}); handing it to ${unanswered.handoffAIId ?? "nobody"}.`,
    );
    this.emit("message-unanswered", unanswered);
  }

  // --- Room scope (see RoomScope) ---

  setRoomAllowedAIs(roomId: string, aiIds: string[]): void {
    this.roomScope.setAllowed(roomId, aiIds);
  }

  /** Back to an ordinary room: every AI may speak, no private mode. */
  clearRoomAllowedAIs(roomId: string): void {
    this.roomScope.clearScope(roomId);
  }

  /**
   * Mark a room as a 1-1 chat: exactly one reply per user message, and no
   * unprompted background chatter. Pair it with setRoomAllowedAIs.
   */
  setRoomDirectOnly(roomId: string, directOnly = true): void {
    this.roomScope.setDirectOnly(roomId, directOnly);
  }

  /**
   * Mark a room as a private group: it runs like the main room, but only its
   * members speak and only they may be addressed. Pair it with
   * setRoomAllowedAIs.
   */
  setRoomPrivateGroup(roomId: string, isGroup = true): void {
    this.roomScope.setPrivateGroup(roomId, isGroup);
  }

  /**
   * While @Chat works on an answer, AIs don't start rounds of their own in
   * the room - otherwise one of them answers the question meant for @Chat.
   * Replies to people still go out.
   */
  setRoomOnHold(roomId: string | undefined, onHold: boolean): void {
    this.roomScope.setOnHold(normalizeRoomId(roomId), onHold);
  }

  /**
   * Seed an empty room with another room's conversation, so models added to
   * a private chat (which moves it to a new room id) see what was said. A room
   * that already has a conversation of its own keeps it. Returns how many
   * messages were copied.
   */
  copyRoomContext(fromRoomId: string, toRoomId: string): number {
    return this.contextManager.copyRoom(fromRoomId, toRoomId);
  }

  // --- Lookups the server uses ---

  findAIByNormalizedAlias(normalizedAlias: string | null | undefined) {
    return findAIByNormalizedAlias(this.aiServices, normalizedAlias);
  }

  getAIDisplayName(aiService: OrchestratorAIService | null) {
    return getAIDisplayName(aiService);
  }

  getMentionTokenForAI(ai: OrchestratorAIService | null) {
    return getMentionTokenForAI(ai);
  }

  // --- AI message budget (see AIStreakTracker) ---

  /**
   * Reserve one AI message in the room for a responder outside the
   * orchestrator (@Chat). False means the room is at its limit: don't post.
   */
  claimAITurn(roomId?: string): boolean {
    return this.streak.claim(normalizeRoomId(roomId));
  }

  canAIsSpeak(roomId?: string): boolean {
    return this.streak.canSpeak(normalizeRoomId(roomId));
  }

  getRoomAIStatus(roomId?: string): RoomAIStatus {
    return this.streak.getStatus(normalizeRoomId(roomId));
  }

  // --- @Chat ---

  /**
   * Tell the room AIs' prompts whether @Chat can answer. The orchestrator
   * doesn't run @Chat itself, so the server sets this once its assistant
   * starts (or clears it if that fails); until then prompts leave @Chat out.
   */
  setChatAssistant(info: ChatAssistantCapabilities | null): void {
    this.chatAssistant = info;
  }

  /**
   * @Chat answers in private rooms too, but never files issues there: an
   * issue would publish the private chat.
   */
  getChatAssistantInfo(roomId?: string): ChatAssistantPromptInfo {
    if (!this.chatAssistant) return { available: false };
    return {
      available: true,
      canFileIssues:
        this.chatAssistant.canFileIssues && !isPrivateRoomId(roomId),
      canReadCode: this.chatAssistant.canReadCode ?? false,
    };
  }

  // --- Room reset and debugging ---

  /**
   * Start a room over: forget its conversation (window and digest) and the
   * prompts on record, and drop replies still queued for it. Replies already
   * being written are dropped when they finish (see ResponseGenerator).
   */
  clearRoom(roomId?: string): void {
    const room = normalizeRoomId(roomId);
    this.contextManager.clearRoom(room);
    this.unanswered.clearRoom(room);
    this.responseQueue.removeWhere((response) => response.roomId === room);
    this.promptLog.clearRoom(room);
    if (room === DEFAULT_ROOM_ID) {
      // An empty room has no lull to break, so background chatter and
      // silence-breakers wait until someone posts
      this.lastAIMessageTime = 0;
    }
  }

  /** Whether the room was cleared at or after `since` (ms epoch). */
  wasRoomClearedSince(roomId: string | undefined, since: number): boolean {
    return this.contextManager.wasClearedSince(roomId, since);
  }

  /**
   * The prompt behind the newest AI message in the room that has one on
   * record. @Chat's answers and replies from before a restart have none, so
   * those are skipped. Null when no AI message in the window has one.
   */
  getLatestPrompt(roomId?: string): PromptRecord | null {
    const room = normalizeRoomId(roomId);
    return (
      this.contextManager
        .getContext(this.contextManager.maxMessages, room)
        .flatMap(({ senderType, aiId }) =>
          senderType === "ai" && aiId ? [aiId] : [],
        )
        .reverse()
        .map((aiId) => this.promptLog.get(room, aiId))
        .find((record) => record !== undefined) ?? null
    );
  }

  /**
   * What a new message needs to quote-reply `messageId`, or null when the
   * room's window doesn't hold it. Looked up in that room only, so a quote
   * can't carry a private chat's words into another room.
   */
  getReplyFields(
    roomId: string | undefined,
    messageId: string,
  ): ReplyFields | null {
    const quoted = this.contextManager.findMessage(roomId, messageId);
    return quoted && quoted.senderType !== "system"
      ? toReplyFields(quoted)
      : null;
  }

  // --- Status and lifecycle ---

  getStatus() {
    return {
      aiServices: this.aiServices.size,
      activeAIs: this.activeAIs.length,
      maxAIMessages: this.streak.maxMessages,
      rooms: this.streak.getAllStatuses(),
      pendingResponses: this.responseQueue.pendingCount,
      activeResponses: this.responseQueue.activeResponseCount,
      contextSize: this.contextManager.size(),
      queueStatus: this.messageBroker.getQueueStatus(),
    };
  }

  /** Responses currently generating (bounded by maxConcurrentResponses). */
  get activeResponseCount(): number {
    return this.responseQueue.activeResponseCount;
  }

  startBackgroundConversation() {
    this.backgroundLoop.start();
  }

  stopBackgroundConversation() {
    this.backgroundLoop.stop();
  }

  cleanup() {
    this.backgroundLoop.stop();
    this.messageBroker.removeAllListeners();
    this.removeAllListeners();
    this.registry.clear();
    this.contextManager.clear();
    this.promptLog.clear();
    this.messageBroker.clearQueue();
    this.responseQueue.clear();
    this.streak.clear();
    this.roomScope.clear();
    this.unanswered.clear();
  }
}
