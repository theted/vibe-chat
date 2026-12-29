/**
 * How many AIs answer, which ones, and how long each waits.
 */

import {
  DEFAULTS,
  DELAY_CALC,
  DELAY_DISTRIBUTION,
  TIMING,
  TYPING_SIMULATION,
} from "@/orchestrator/constants.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import { sampleWeighted } from "@/utils/orchestrator/random.js";

type AIServiceMap = Map<string, OrchestratorAIService>;

/** Draw between min and max responders from the candidates. */
export const selectRespondingAIs = (
  aiServices: AIServiceMap,
  candidates: string[],
  minResponders: number,
  maxResponders: number,
) => {
  const availableAIs = candidates.filter(
    (aiId) => aiServices.get(aiId)?.isActive,
  );

  const numResponders = Math.min(
    Math.floor(Math.random() * (maxResponders - minResponders + 1)) +
      minResponders,
    availableAIs.length,
  );
  // Weighted sample without replacement: chattier AIs speak up more often
  // but everyone still gets a turn eventually
  return sampleWeighted(
    availableAIs,
    numResponders,
    (aiId) => aiServices.get(aiId)?.traits?.chattiness ?? 1,
  );
};

/**
 * Standard normal sample via Box-Muller transform.
 */
const sampleStandardNormal = () => {
  const u1 = Math.random() || Number.EPSILON;
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
};

/**
 * Sample a delay from a log-normal distribution shaped to the [minMs, maxMs]
 * band. Uniform sampling makes replies land evenly spread, which reads as a
 * metronome; log-normal clusters most replies early with occasional
 * stragglers - closer to how humans actually reply.
 */
export const sampleConversationalDelay = (minMs: number, maxMs: number) => {
  const spread = Math.max(0, maxMs - minMs);
  const logNormal = Math.exp(DELAY_DISTRIBUTION.SIGMA * sampleStandardNormal());
  const delay =
    minMs + spread * logNormal * DELAY_DISTRIBUTION.MEDIAN_BAND_POSITION;
  return Math.min(delay, maxMs * DELAY_DISTRIBUTION.MAX_OVERSHOOT);
};

/**
 * How long to hold a generated response while the typing indicator stays
 * visible, so long messages visibly "take longer to type" than quips.
 */
export const calculateTypingHold = (responseLength: number) => {
  const typingMs = (responseLength / TYPING_SIMULATION.CHARS_PER_SECOND) * 1000;
  return Math.floor(
    Math.min(
      Math.max(typingMs, TYPING_SIMULATION.MIN_HOLD_MS),
      TYPING_SIMULATION.MAX_HOLD_MS,
    ),
  );
};

/** The bands the delays below are sampled from, in ms. */
export type ResponseDelays = {
  minUserResponseDelay: number;
  maxUserResponseDelay: number;
  minBackgroundDelay: number;
  maxBackgroundDelay: number;
  minDelayBetweenAI: number;
  maxDelayBetweenAI: number;
};

type ResponseDelayInput = ResponseDelays & {
  /** Place in the round of replies: 0 answers first. */
  index: number;
  isUserResponse?: boolean;
  isMentioned?: boolean;
  /** AIs writing in the room right now. */
  typingAICount?: number;
};

/** Extra wait while others are typing, so replies don't pile up. */
const sampleTypingAwarenessDelay = (typingAICount: number) =>
  typingAICount > 0
    ? typingAICount *
      TIMING.TYPING_AWARENESS_DELAY *
      (TIMING.TYPING_AWARENESS_JITTER_MIN +
        Math.random() * TIMING.TYPING_AWARENESS_JITTER_SPREAD)
    : 0;

export const calculateResponseDelay = ({
  index,
  isUserResponse = true,
  isMentioned = false,
  typingAICount = 0,
  minUserResponseDelay,
  maxUserResponseDelay,
  minBackgroundDelay,
  maxBackgroundDelay,
  minDelayBetweenAI,
  maxDelayBetweenAI,
}: ResponseDelayInput): number => {
  if (index === 0 && isUserResponse) {
    const { MIN_FIRST_RESPONDER_DELAY: min, MAX_FIRST_RESPONDER_DELAY: max } =
      DEFAULTS;
    return Math.floor(min + Math.random() * (max - min));
  }

  const sampledDelay = isUserResponse
    ? sampleConversationalDelay(minUserResponseDelay, maxUserResponseDelay)
    : sampleConversationalDelay(minBackgroundDelay, maxBackgroundDelay);
  // A mentioned AI answers fast; the others hold back while someone types
  const baseDelay = isMentioned
    ? Math.max(
        TIMING.MIN_MENTIONED_DELAY,
        sampledDelay * TIMING.MENTIONED_DELAY_MULTIPLIER,
      )
    : sampledDelay *
      Math.min(
        1 + typingAICount * TIMING.TYPING_AWARENESS_STEP,
        TIMING.TYPING_AWARENESS_MAX_MULTIPLIER,
      );

  // Per-AI sampled gap instead of a fixed ladder: occasionally two AIs land
  // close together ("collisions"), occasionally one lags far behind
  const staggerDelay =
    index * sampleConversationalDelay(minDelayBetweenAI, maxDelayBetweenAI);

  const catchUpDelay =
    Math.random() ** DELAY_CALC.CATCH_UP_POWER * DELAY_CALC.CATCH_UP_MULTIPLIER;

  return Math.floor(
    baseDelay +
      staggerDelay +
      catchUpDelay +
      sampleTypingAwarenessDelay(typingAICount),
  );
};
