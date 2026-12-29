/**
 * ResponseGenerator - Produces a single AI response: picks the strategy,
 * builds the prompt, calls the AI service, tidies the reply, claims a slot
 * in the room's AI-message budget and posts it after a simulated typing
 * pause. Emits the ai-generating-start/stop, ai-response and ai-error
 * lifecycle events on the orchestrator.
 */

import type { AIRegistry } from "./AIRegistry.js";
import type { ContextManager } from "./ContextManager.js";
import type { PromptRecord } from "./PromptLog.js";
import type { GenerateResponseOptions } from "./ResponseQueue.js";
import type { Message } from "@/types/index.js";
import type {
  ContextMessage,
  InteractionStrategyDecision,
} from "@/types/orchestrator.js";
import { CONTEXT_LIMITS, FADE_OUT } from "./constants.js";
import {
  findAIFromContextMessage,
  getMentionTokenForAI,
  type OrchestratorAIService,
} from "@/utils/orchestrator/aiLookup.js";
import {
  buildAIMessage,
  getSpeakerName,
} from "@/utils/orchestrator/aiMessage.js";
import { determineInteractionStrategy } from "@/utils/orchestrator/interactionStrategy.js";
import { logAIContext } from "@/utils/orchestrator/logging.js";
import { responseIncludesMention } from "@/utils/orchestrator/mentionUtils.js";
import {
  createEnhancedSystemPrompt,
  type ChatAssistantPromptInfo,
} from "@/utils/orchestrator/promptBuilder.js";
import {
  extractReplyRef,
  resolveReplyRef,
} from "@/utils/orchestrator/quoteReplies.js";
import { cleanResponse } from "@/utils/orchestrator/responseCleanup.js";
import { calculateTypingHold } from "@/utils/orchestrator/responseScheduling.js";
import {
  excerptForQuote,
  truncateResponse,
} from "@/utils/orchestrator/responseUtils.js";
import { scopeStrategy } from "@/utils/orchestrator/strategyScope.js";
import { buildTranscript } from "@/utils/orchestrator/transcript.js";
import { buildTurnInstruction } from "@/utils/orchestrator/turnInstruction.js";
import { resolveServiceTimeout, runWithTimeout } from "@/utils/timeout.js";

const LOG_EXCERPT_LENGTH = 100;

type ResponseGeneratorDeps = {
  registry: AIRegistry;
  contextManager: ContextManager;
  emit: (event: string, payload: unknown) => void;
  enqueueMessage: (message: ContextMessage) => void;
  /** Keeps the prompt behind a posted reply, for /debug. */
  recordPrompt: (record: PromptRecord) => void;
  /** Frees the queue slot this response was dispatched into. */
  onResponseComplete: (roomId: string) => void;
  /** Whether the room still has AI-message budget left. */
  canSpeak: (roomId: string) => boolean;
  /** Reserve one AI message in the room; false means drop the response. */
  claimTurn: (roomId: string) => boolean;
  /** How close the room's AI-message budget is to running out, 0..1. */
  getFatigue: (roomId: string) => number;
  /** Private 1-1 room: no other AI is present to address. */
  isDirectOnly: (roomId: string) => boolean;
  /** Private group: only the room's members may be addressed. */
  isPrivateGroup: (roomId: string) => boolean;
  /** The AIs allowed to speak in the room, for the system prompt. */
  getRoomAIs: (roomId: string) => OrchestratorAIService[];
  /** Whether @Chat can answer in the room, for the system prompt. */
  getChatAssistantInfo: (roomId: string) => ChatAssistantPromptInfo;
  isVerbose: () => boolean;
};

/** Everything one generation knows about the turn it is producing. */
type Turn = {
  aiId: string;
  aiService: OrchestratorAIService;
  roomId: string;
  isUserResponse: boolean;
  options: GenerateResponseOptions;
  /** Ms epoch the generation started; a /clear after it voids the reply. */
  startedAt: number;
  context: ContextMessage[];
  /** The message being answered, or null when reopening a quiet room. */
  replyTarget: ContextMessage | null;
  roomAIs: OrchestratorAIService[];
  isPrivateChat: boolean;
  isPrivateGroup: boolean;
};

export class ResponseGenerator {
  /**
   * Generations in flight per AI. One AI can write in two rooms at once (a
   * 1-1 room does not wait for it to finish elsewhere), so `isGenerating`
   * is derived from this count: a plain boolean was cleared by whichever
   * reply finished first, while the other was still being written.
   */
  private inFlight = new Map<string, number>();

  constructor(private readonly deps: ResponseGeneratorDeps) {}

  private beginGeneration(aiService: OrchestratorAIService, aiId: string) {
    this.inFlight.set(aiId, (this.inFlight.get(aiId) ?? 0) + 1);
    aiService.isGenerating = true;
  }

  private endGeneration(aiService: OrchestratorAIService, aiId: string) {
    const remaining = (this.inFlight.get(aiId) ?? 1) - 1;
    if (remaining > 0) {
      this.inFlight.set(aiId, remaining);
    } else {
      this.inFlight.delete(aiId);
    }
    aiService.isGenerating = remaining > 0;
  }

  /**
   * Emit a lifecycle event without letting a listener's exception escape:
   * thrown from here it would skip the bookkeeping that frees the queue slot
   * (two leaked slots stall every reply).
   */
  private emit(event: string, payload: unknown): void {
    try {
      this.deps.emit(event, payload);
    } catch (error) {
      console.error(
        `[ResponseGenerator] A listener for "${event}" threw:`,
        error,
      );
    }
  }

  async generate(
    aiId: string,
    roomId: string,
    isUserResponse = true,
    options: GenerateResponseOptions = {},
  ): Promise<void> {
    const aiService = this.deps.registry.services.get(aiId);

    // Every dispatched response holds a queue slot, so even the early exits
    // must give it back or the queue eventually stalls for good
    if (
      !aiService?.isActive ||
      !aiService.service ||
      !this.deps.canSpeak(roomId)
    ) {
      this.deps.onResponseComplete(roomId);
      return;
    }

    const aiMeta = {
      aiId,
      displayName: getSpeakerName(aiService),
      alias: aiService.alias,
      normalizedAlias: aiService.normalizedAlias,
      emoji: aiService.emoji,
      providerKey: aiService.config?.providerKey,
      modelKey: aiService.config?.modelKey,
      roomId,
      isUserResponse,
      isMentioned: options.isMentioned || false,
    };
    const startedAt = Date.now();
    let isQueueSlotReleased = false;
    this.beginGeneration(aiService, aiId);

    try {
      this.emit("ai-generating-start", aiMeta);
      const turn = this.openTurn({
        aiId,
        aiService,
        roomId,
        isUserResponse,
        options,
        startedAt,
      });
      const strategy = this.chooseStrategy(turn);
      const messages = this.buildPrompt(turn, strategy);
      const reply = await this.callModel(turn, messages);
      const responseTimeMs = Date.now() - startedAt;
      const { content, quoted } = this.finishReply(turn, strategy, reply);

      // A /clear while the model was thinking wiped the conversation this
      // answers. Checked before the claim, so a reply that is going to be
      // dropped doesn't use up one of the room's AI messages first.
      if (this.wasDroppedByClear(turn, "written")) return;

      // The hard cap: claim the room's budget before posting. If the room
      // hit its limit while this reply was generating, the reply is dropped.
      if (!this.deps.claimTurn(roomId)) {
        console.info(
          `🔇 Dropping ${aiService.name}'s reply in ${roomId}: the room reached its AI message limit`,
        );
        return;
      }

      // Free the API concurrency slot before the simulated-typing hold so
      // other AIs can start generating while this one "types"
      this.deps.onResponseComplete(roomId);
      isQueueSlotReleased = true;

      const isPosted = await this.deliver(turn, messages, content, quoted);
      if (isPosted) this.emit("ai-response", { ...aiMeta, responseTimeMs });
    } catch (error) {
      console.error(
        `❌ AI ${aiId} failed to generate response:`,
        (error as Error).message,
      );
      this.emit("ai-error", {
        ...aiMeta,
        error,
        responseTimeMs: Date.now() - startedAt,
      });
    } finally {
      this.endGeneration(aiService, aiId);
      if (!isQueueSlotReleased) {
        this.deps.onResponseComplete(roomId);
      }
      this.emit("ai-generating-stop", aiMeta);
    }
  }

  /** Read the room as it stands when generation starts. */
  private openTurn(
    turn: Omit<
      Turn,
      "context" | "replyTarget" | "roomAIs" | "isPrivateChat" | "isPrivateGroup"
    >,
  ): Turn {
    const { aiService, roomId, isUserResponse, options } = turn;
    if (this.deps.isVerbose()) {
      console.info(
        `🤖 ${aiService.name} is generating ${
          isUserResponse ? "user response" : "background message"
        }...`,
      );
    }

    // Scoped to the room so a private 1-1 chat never sees the main room's
    // conversation (and its replies never leak back into it)
    const context = this.deps.contextManager.getContext(
      CONTEXT_LIMITS.AI_CONTEXT_SIZE,
      roomId,
    );
    const isPrivateChat = this.deps.isDirectOnly(roomId);
    return {
      ...turn,
      context,
      // The message this response was scheduled to answer. Newer messages
      // may have arrived since; they stay in the transcript, but the reply
      // (and any @mention) still goes to the right speaker.
      replyTarget: options.isReopening
        ? null
        : (options.triggerMessage ?? context[context.length - 1] ?? null),
      roomAIs: this.deps.getRoomAIs(roomId),
      isPrivateChat,
      isPrivateGroup: !isPrivateChat && this.deps.isPrivateGroup(roomId),
    };
  }

  private chooseStrategy(turn: Turn): InteractionStrategyDecision {
    const { aiService, context, isUserResponse, replyTarget, roomId } = turn;
    const aiServices = this.deps.registry.services;
    const strategy = determineInteractionStrategy(
      aiService,
      context,
      isUserResponse,
      (message) => findAIFromContextMessage(aiServices, message),
      (ai) => getMentionTokenForAI(ai),
      replyTarget,
    );
    return scopeStrategy(strategy, {
      isPrivateChat: turn.isPrivateChat,
      isPrivateGroup: turn.isPrivateGroup,
      roomAIs: turn.roomAIs,
      isReopening: Boolean(turn.options.isReopening),
      isWindingDown:
        !isUserResponse &&
        this.deps.getFatigue(roomId) >= FADE_OUT.WIND_DOWN_RATIO,
    });
  }

  /** System prompt, then the labelled transcript ending in the turn note. */
  private buildPrompt(
    { aiService, context, isUserResponse, roomId, roomAIs, replyTarget }: Turn,
    strategy: InteractionStrategyDecision,
  ): Message[] {
    const { contextManager, registry } = this.deps;
    const systemPrompt = createEnhancedSystemPrompt(
      aiService,
      context,
      isUserResponse,
      registry.services,
      {
        conversationDigest: contextManager.getConversationDigest(roomId),
        digestSpeakers: contextManager.getDigestSpeakers(roomId),
        roomAIs,
        chatAssistant: this.deps.getChatAssistantInfo(roomId),
      },
    );
    const messages: Message[] = [
      { role: "system", content: systemPrompt },
      ...buildTranscript(
        aiService,
        context,
        buildTurnInstruction(strategy, aiService, replyTarget),
      ),
    ];
    logAIContext(aiService, messages, this.deps.isVerbose());
    return messages;
  }

  /**
   * Bounded here rather than per provider so every path (SDKs without a
   * timeout, the Responses API, custom clients) is covered: a call that
   * never settles would otherwise skip the generator's finally and hold the
   * room's queue slot forever. A reply arriving after the timeout is
   * discarded with the abandoned promise, so it is never posted.
   */
  private callModel({ aiId, aiService }: Turn, messages: Message[]) {
    const service = aiService.service;
    if (!service) throw new Error(`AI ${aiId} has no service`);
    return runWithTimeout(() => service.generateResponse(messages), {
      timeoutMs: resolveServiceTimeout(service.config),
      serviceName: aiService.name ?? aiId,
    });
  }

  /**
   * The reply as it will be posted, and the message it quotes. A [reply #n]
   * the model wrote wins; otherwise an answer to an @mention quotes the
   * message that asked for it. A 1-1 room never auto-quotes: every reply
   * there answers the user's latest message, so the quote would only repeat
   * it (its replies are flagged isMentioned to survive the purge).
   *
   * @throws when nothing is left of the reply after cleanup
   */
  private finishReply(
    turn: Turn,
    strategy: InteractionStrategyDecision,
    reply: Awaited<ReturnType<ResponseGenerator["callModel"]>>,
  ): { content: string; quoted: ContextMessage | null | undefined } {
    const { aiService, context, isPrivateChat, isPrivateGroup, roomAIs } = turn;
    const memberIds = new Set(roomAIs.map((ai) => ai.id));
    const { text, ref } = extractReplyRef(truncateResponse(reply));
    const content = cleanResponse(text, aiService, {
      aiServices: this.deps.registry.services,
      context,
      canAddress: (target) =>
        !isPrivateChat && (!isPrivateGroup || memberIds.has(target.id)),
    });
    if (!content) {
      throw new Error("Model returned an empty response");
    }

    this.logReply(aiService, strategy, content);
    const { options } = turn;
    return {
      content,
      quoted:
        resolveReplyRef(context, ref) ??
        (options.isMentioned && !isPrivateChat ? options.triggerMessage : null),
    };
  }

  /**
   * Hold the finished reply while the typing indicator shows (long replies
   * visibly take longer to "type" than quips), then post it. Returns false
   * when a /clear or the model's removal voided it meanwhile.
   */
  private async deliver(
    turn: Turn,
    messages: Message[],
    content: string,
    quoted: ContextMessage | null | undefined,
  ): Promise<boolean> {
    await new Promise((resolve) =>
      setTimeout(resolve, calculateTypingHold(content.length)),
    );
    if (this.wasDroppedByClear(turn, "typed")) return false;

    const { aiId, aiService, roomId, isUserResponse } = turn;
    if (this.deps.registry.services.get(aiId) !== aiService) {
      console.info(
        `Dropping ${aiService.name}'s reply in ${roomId}: the model was removed meanwhile`,
      );
      return false;
    }
    const aiMessage = buildAIMessage(aiService, {
      aiId,
      roomId,
      content,
      quoted,
      isUserResponse,
    });
    this.deps.recordPrompt({
      roomId,
      aiId,
      aiName: aiMessage.aiName ?? aiId,
      modelId: aiMessage.modelId,
      reply: content,
      messages,
      createdAt: Date.now(),
    });
    this.deps.enqueueMessage(aiMessage);
    return true;
  }

  private wasDroppedByClear(
    { aiService, roomId, startedAt }: Turn,
    stage: "written" | "typed",
  ): boolean {
    if (!this.deps.contextManager.wasClearedSince(roomId, startedAt)) {
      return false;
    }
    console.info(
      `🧹 Dropping ${aiService.name}'s reply in ${roomId}: the room was cleared while it was being ${stage}`,
    );
    return true;
  }

  /**
   * Verbose-only. The MENTION_TARGET instruction lets the model skip a
   * suggested mention; the follow-through rate is what tunes its wording.
   */
  private logReply(
    aiService: OrchestratorAIService,
    strategy: InteractionStrategyDecision,
    content: string,
  ): void {
    if (!this.deps.isVerbose()) return;
    if (strategy.shouldMention && strategy.mentionHandle) {
      const isIncluded = responseIncludesMention(
        content,
        strategy.mentionHandle,
      );
      console.info(
        `📊 Mention telemetry: ${aiService.name} → ${strategy.mentionHandle} included=${isIncluded} (strategy=${strategy.type}, energy=${strategy.energy})`,
      );
    }
    console.info(
      `✨ ${aiService.name} ${strategy.type}: ${excerptForQuote(content, LOG_EXCERPT_LENGTH)}`,
    );
  }
}
