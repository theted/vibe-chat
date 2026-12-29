/**
 * ResponseScheduler - Decides which AIs answer a message and when, then
 * enqueues the resulting batch on the response queue.
 *
 * Rules, in order:
 * - Nothing is scheduled past the room's AI-message budget (see
 *   AIStreakTracker); queued and generating replies count against it.
 * - A message that @mentions AIs in the room is answered by exactly those
 *   AIs - nobody else steps in, even if a mentioned AI is busy.
 * - Otherwise a few AIs are picked at random, weighted by chattiness. A
 *   private group picks from its members only, and up to
 *   PRIVATE_GROUP_RESPONDERS of them rather than a share of the room.
 * - An AI never gets a second queued reply in the same room; a new mention
 *   retargets the reply it already has queued instead (unless that reply
 *   answers a person who @mentioned it).
 * - Every queued reply carries the message it answers, so a reply that is
 *   generated after newer messages arrive still answers the right speaker.
 */

import type { AIRegistry } from "./AIRegistry.js";
import type { AIStreakTracker } from "./AIStreakTracker.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import type { QueuedResponse, ResponseQueue } from "./ResponseQueue.js";
import type { RoomScope } from "./RoomScope.js";
import {
  FADE_OUT,
  PRIVATE_GROUP_RESPONDERS,
  REOPENING,
  RESPONDER_CONFIG,
} from "./constants.js";
import {
  calculateResponseDelay,
  sampleConversationalDelay,
  selectRespondingAIs,
  type ResponseDelays,
} from "@/utils/orchestrator/responseScheduling.js";

type ResponseSchedulerDeps = {
  registry: AIRegistry;
  /** Who may speak in a room, its private mode, and whether it is on hold. */
  roomScope: RoomScope;
  /** The rooms' AI-message budgets. */
  streak: Pick<AIStreakTracker, "remaining" | "getFatigue">;
  queue: Pick<
    ResponseQueue,
    "countForRoom" | "enqueueBatch" | "findPending" | "retarget"
  >;
  /** The room's newest message: what a round answers unless told otherwise. */
  getLastMessage: (roomId: string) => ContextMessage | undefined;
  delays: ResponseDelays;
};

type ScheduleOptions = {
  /** Message being answered; defaults to the room's latest message. */
  trigger?: ContextMessage;
  /** Single AI reopening a quiet room - see REOPENING constants. */
  isReopening?: boolean;
};

/** What a round of replies answers. */
type Round = {
  roomId: string;
  trigger: ContextMessage | undefined;
  isUserResponse: boolean;
};

type ReplyPlan = Round & {
  isMentioned: boolean;
  /** Stretches background delays as the room's budget runs out. */
  delayMultiplier?: number;
  /**
   * AI whose message is being posted right now. It stays flagged as
   * generating until delivery finishes, but it is done typing, so it
   * mustn't count towards typing awareness.
   */
  postingAiId?: string;
};

export class ResponseScheduler {
  constructor(private readonly deps: ResponseSchedulerDeps) {}

  /**
   * Schedule a round of replies to a message: a human's post (isUserResponse)
   * or a background tick.
   */
  schedule(
    roomId: string,
    isUserResponse = true,
    { trigger: explicitTrigger, isReopening = false }: ScheduleOptions = {},
  ): void {
    const { roomScope } = this.deps;
    const roomAIs = this.getRoomAIs(roomId);
    const budget = this.getAvailableBudget(roomId);
    if (roomAIs.length === 0 || budget <= 0) return;

    const trigger = explicitTrigger ?? this.deps.getLastMessage(roomId);

    // A private 1-1 chat only ever answers the user, exactly once. Background
    // rounds and silence-breakers would make the model talk to itself.
    if (roomScope.isDirectOnly(roomId)) {
      if (!isUserResponse || isReopening) return;
      this.scheduleDirectReply(roomId, roomAIs[0], trigger);
      return;
    }

    if (!isUserResponse && roomScope.isOnHold(roomId)) return;

    if (isReopening) {
      this.scheduleReopening(roomId, this.getIdleAIs(roomId, roomAIs));
      return;
    }

    const round: Round = { roomId, trigger, isUserResponse };
    const mentioned = this.getMentionedAIs(trigger, roomAIs);
    if (mentioned.length > 0) {
      // The mention was scheduled when the message was posted. A background
      // tick only asks again whoever is free and hasn't answered: one more
      // reply for an AI still working on it would answer the message twice
      const responders = isUserResponse
        ? mentioned
        : this.getIdleAIs(roomId, mentioned);
      this.enqueueReplies(responders, budget, { ...round, isMentioned: true });
      return;
    }

    this.scheduleOpenRound(roomAIs, budget, round);
  }

  /**
   * An AI message was just posted: the AIs it @mentions answer it. In a
   * private room that is only ever @Chat handing its answer back to the
   * room's AI.
   */
  scheduleMentionReplies(roomId: string, message: ContextMessage): void {
    if (message.senderType !== "ai" || this.deps.roomScope.isOnHold(roomId)) {
      return;
    }

    const mentioned = this.getMentionedAIs(message, this.getRoomAIs(roomId));
    const budget = this.getAvailableBudget(roomId);
    if (mentioned.length === 0 || budget <= 0) return;

    this.enqueueReplies(mentioned, budget, {
      roomId,
      trigger: message,
      isUserResponse: false,
      isMentioned: true,
      postingAiId: message.aiId,
    });
  }

  /** Active AIs allowed to speak in the room. */
  private getRoomAIs(roomId: string): string[] {
    const { registry, roomScope } = this.deps;
    return roomScope.filter(roomId, registry.activeIds);
  }

  /** AI messages the room can still take, minus replies already in flight. */
  private getAvailableBudget(roomId: string): number {
    const { streak, queue } = this.deps;
    return streak.remaining(roomId) - queue.countForRoom(roomId);
  }

  /** Room AIs free to take on a new reply: not generating, none queued. */
  private getIdleAIs(roomId: string, roomAIs: string[]): string[] {
    const { registry, queue } = this.deps;
    return roomAIs.filter(
      (aiId) =>
        !registry.services.get(aiId)?.isGenerating &&
        !queue.findPending(roomId, aiId),
    );
  }

  /** Room AIs the message @mentions, never including its own author. */
  private getMentionedAIs(
    message: ContextMessage | undefined,
    roomAIs: string[],
  ): string[] {
    const targets = new Set(message?.mentionsNormalized ?? []);
    if (targets.size === 0) return [];

    return roomAIs.filter((aiId) => {
      const alias = this.deps.registry.services.get(aiId)?.normalizedAlias;
      return alias != null && targets.has(alias) && aiId !== message?.aiId;
    });
  }

  private getFadeProgress(roomId: string): number {
    const fatigue = this.deps.streak.getFatigue(roomId);
    if (fatigue <= FADE_OUT.START_RATIO) return 0;
    return Math.min(
      (fatigue - FADE_OUT.START_RATIO) / (1 - FADE_OUT.START_RATIO),
      1,
    );
  }

  private getResponderRange(eligibleCount: number, isUserResponse: boolean) {
    if (isUserResponse) {
      const max = Math.min(
        Math.max(
          RESPONDER_CONFIG.USER_RESPONSE_MIN_COUNT,
          Math.ceil(
            eligibleCount * RESPONDER_CONFIG.USER_RESPONSE_MAX_MULTIPLIER,
          ),
        ),
        RESPONDER_CONFIG.USER_RESPONSE_MAX_COUNT,
      );
      return { min: RESPONDER_CONFIG.USER_RESPONSE_MIN_BASE, max };
    }

    const max = Math.min(
      Math.max(
        RESPONDER_CONFIG.BACKGROUND_MIN_COUNT,
        Math.ceil(eligibleCount * RESPONDER_CONFIG.BACKGROUND_MAX_MULTIPLIER),
      ),
      RESPONDER_CONFIG.BACKGROUND_MAX_COUNT,
    );
    return { min: RESPONDER_CONFIG.BACKGROUND_MIN_BASE, max };
  }

  /**
   * When a reply is due: `delayMs` from now, scaled by the AI's tempo (and
   * by `stretch`, for a room that is winding down).
   */
  private getDueTime(aiId: string, delayMs: number, stretch = 1): number {
    const tempo = this.deps.registry.services.get(aiId)?.traits?.tempo ?? 1;
    return Date.now() + Math.floor(delayMs * tempo * stretch);
  }

  /**
   * Nobody was @mentioned, so a few of the room's AIs answer, picked at
   * random. A background round may pick nobody at all.
   */
  private scheduleOpenRound(
    roomAIs: string[],
    budget: number,
    round: Round,
  ): void {
    const { roomId, trigger, isUserResponse } = round;
    const { registry, roomScope, queue } = this.deps;

    // Fade-out: as the AI-message budget depletes, background rounds get
    // skipped more often so the conversation trails off instead of stopping
    const fadeProgress = this.getFadeProgress(roomId);
    if (!isUserResponse && fadeProgress > 0) {
      const responseProbability =
        1 - fadeProgress * (1 - FADE_OUT.MIN_RESPONSE_PROBABILITY);
      if (Math.random() > responseProbability) return;
    }

    // Whoever wrote the message doesn't answer it. A private group's members
    // stay eligible while busy in another room, like a 1-1 partner: with so
    // few of them, skipping the busy ones can leave the user unanswered.
    const isPrivateGroup = roomScope.isPrivateGroup(roomId);
    const candidates = isPrivateGroup
      ? roomAIs.filter((aiId) => !queue.findPending(roomId, aiId))
      : this.getIdleAIs(roomId, roomAIs);
    const eligibleAIs = candidates.filter((aiId) => aiId !== trigger?.aiId);
    if (eligibleAIs.length === 0) return;

    const { min, max } = isPrivateGroup
      ? {
          min: PRIVATE_GROUP_RESPONDERS.MIN,
          max: Math.min(PRIVATE_GROUP_RESPONDERS.MAX, eligibleAIs.length),
        }
      : this.getResponderRange(eligibleAIs.length, isUserResponse);
    const responders = selectRespondingAIs(
      registry.services,
      eligibleAIs,
      Math.min(min, budget),
      Math.min(max, budget),
      eligibleAIs,
    );

    this.enqueueReplies(responders, budget, {
      ...round,
      isMentioned: false,
      // Fatigue also stretches delays so late-conversation replies slow down
      delayMultiplier: isUserResponse
        ? 1
        : 1 + fadeProgress * (FADE_OUT.MAX_DELAY_STRETCH - 1),
    });
  }

  /**
   * Queue one reply per AI, staggered. An AI that already has a reply queued
   * in the room gets it retargeted at this message when it was @mentioned
   * here, and is otherwise left alone - one queued reply per AI per room.
   */
  private enqueueReplies(
    aiIds: string[],
    budget: number,
    {
      roomId,
      trigger,
      isUserResponse,
      isMentioned,
      delayMultiplier = 1,
      postingAiId,
    }: ReplyPlan,
  ): void {
    const { registry, delays, queue } = this.deps;
    const typingAICount = this.getRoomAIs(roomId).filter(
      (aiId) =>
        aiId !== postingAiId && registry.services.get(aiId)?.isGenerating,
    ).length;

    const fresh: QueuedResponse[] = [];
    aiIds.forEach((aiId, index) => {
      const delay = calculateResponseDelay({
        index,
        isUserResponse,
        isMentioned,
        typingAICount,
        ...delays,
      });
      const reply = {
        isUserResponse,
        options: { isMentioned, triggerMessage: trigger },
        scheduledTime: this.getDueTime(aiId, delay, delayMultiplier),
      };

      const pending = queue.findPending(roomId, aiId);
      if (pending) {
        if (isMentioned && !this.owesPerson(pending, trigger)) {
          queue.retarget(pending, reply);
        }
        return;
      }
      if (fresh.length < budget) fresh.push({ aiId, roomId, ...reply });
    });

    queue.enqueueBatch(fresh);
  }

  /**
   * A queued reply to a person who @mentioned the AI isn't handed over to
   * an AI's later mention - the person would never get their answer.
   */
  private owesPerson(
    pending: QueuedResponse,
    newTrigger: ContextMessage | undefined,
  ): boolean {
    return (
      Boolean(pending.options.isMentioned) &&
      pending.options.triggerMessage?.senderType === "user" &&
      newTrigger?.senderType !== "user"
    );
  }

  /**
   * The single reply an AI owes the user in a private 1-1 room. No mention
   * bonus and no staggering: there is nobody else queued to stagger against.
   * Unlike the group room this ignores isGenerating: the one model here owes
   * the user an answer even when it is mid-reply in another room. It is
   * flagged as mentioned so the user's next message doesn't purge it.
   */
  private scheduleDirectReply(
    roomId: string,
    aiId: string,
    trigger: ContextMessage | undefined,
  ): void {
    const { delays, queue } = this.deps;
    const delay = calculateResponseDelay({
      index: 0,
      isUserResponse: true,
      isMentioned: true,
      typingAICount: 0,
      ...delays,
    });
    const reply = {
      isUserResponse: true,
      options: { isMentioned: true, triggerMessage: trigger },
      scheduledTime: this.getDueTime(aiId, delay),
    };

    // A follow-up sent before the first answer went out folds into it
    const pending = queue.findPending(roomId, aiId);
    if (pending) {
      queue.retarget(pending, reply);
      return;
    }
    queue.enqueueBatch([{ aiId, roomId, ...reply }]);
  }

  /** Pick one AI to casually break a long silence. */
  private scheduleReopening(roomId: string, eligibleAIs: string[]): void {
    const [reopenerAiId] = selectRespondingAIs(
      this.deps.registry.services,
      eligibleAIs,
      1,
      1,
      eligibleAIs,
    );
    if (!reopenerAiId) return;

    const delay = sampleConversationalDelay(
      REOPENING.MIN_DELAY_MS,
      REOPENING.MAX_DELAY_MS,
    );
    this.deps.queue.enqueueBatch([
      {
        aiId: reopenerAiId,
        roomId,
        isUserResponse: false,
        options: { isReopening: true },
        scheduledTime: this.getDueTime(reopenerAiId, delay),
      },
    ]);
  }
}
