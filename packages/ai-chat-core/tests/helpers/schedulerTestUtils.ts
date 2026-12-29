/**
 * Builds a ResponseScheduler over three fake AIs (AI_ONE..AI_THREE, aliases
 * aione..aithree) and a real RoomScope, with a plain array standing in for
 * the response queue, so tests can inspect what got scheduled without timers.
 */

import { AIRegistry } from "@/orchestrator/AIRegistry.js";
import type { QueuedResponse } from "@/orchestrator/ResponseQueue.js";
import { ResponseScheduler } from "@/orchestrator/ResponseScheduler.js";
import { RoomScope } from "@/orchestrator/RoomScope.js";
import type { ContextMessage } from "@/types/orchestrator.js";

const AI_IDS = ["AI_ONE", "AI_TWO", "AI_THREE"] as const;

type SchedulerTestOptions = {
  /** How spent every room's AI-message budget is, 0..1. */
  fatigue?: number;
  /** AI messages a room may still take. */
  budget?: number;
};

/**
 * Scope a room through the returned `roomScope` (allowlist, private mode,
 * hold) the way the server would; mark an AI busy through `services`.
 */
export const makeTestScheduler = ({
  fatigue = 0,
  budget = 10,
}: SchedulerTestOptions = {}) => {
  const services = new Map(
    AI_IDS.map((id) => [
      id as string,
      {
        id,
        isActive: true,
        isGenerating: false,
        normalizedAlias: id.toLowerCase().replace("_", ""),
        traits: { tempo: 1, chattiness: 1 },
      },
    ]),
  );
  const registry = new AIRegistry();
  services.forEach((ai, id) => registry.services.set(id, ai));
  const roomScope = new RoomScope();

  const batches: QueuedResponse[][] = [];
  const pending: QueuedResponse[] = [];

  const scheduler = new ResponseScheduler({
    registry,
    roomScope,
    streak: { remaining: () => budget, getFatigue: () => fatigue },
    queue: {
      countForRoom: (roomId) =>
        pending.filter((reply) => reply.roomId === roomId).length,
      enqueueBatch: (responses) => {
        batches.push(responses);
        pending.push(...responses);
      },
      findPending: (roomId, aiId) =>
        pending.find((reply) => reply.roomId === roomId && reply.aiId === aiId),
      retarget: (target, update) => {
        target.isUserResponse = update.isUserResponse;
        target.options = update.options;
        target.scheduledTime = Math.min(
          target.scheduledTime,
          update.scheduledTime,
        );
      },
    },
    getLastMessage: () => undefined,
    delays: {
      minUserResponseDelay: 0,
      maxUserResponseDelay: 1,
      minBackgroundDelay: 0,
      maxBackgroundDelay: 1,
      minDelayBetweenAI: 0,
      maxDelayBetweenAI: 1,
    },
  });

  /** Forget everything queued so far, as if it had all been answered. */
  const drain = () => {
    pending.length = 0;
    batches.length = 0;
  };

  return { scheduler, services, roomScope, batches, pending, drain };
};

/** A test scheduler with `roomId` scoped the way the server scopes a 1-1 chat. */
export const makeDirectRoomScheduler = (roomId: string, aiId = "AI_ONE") => {
  const harness = makeTestScheduler();
  harness.roomScope.setAllowed(roomId, [aiId]);
  harness.roomScope.setDirectOnly(roomId, true);
  return harness;
};

/** A stored room message as ContextManager would hand it to the scheduler. */
export const roomMessage = (
  overrides: Partial<ContextMessage> & Pick<ContextMessage, "senderType">,
): ContextMessage => ({
  id: `msg-${Math.random().toString(36).slice(2)}`,
  sender: overrides.senderType === "user" ? "ada" : "Some AI",
  content: "hello",
  roomId: "default",
  mentionsNormalized: [],
  ...overrides,
});
