/**
 * ChatOrchestrator options and how they resolve against the defaults.
 */

import { DEFAULTS } from "./constants.js";
import type { ResponseDelays } from "@/utils/orchestrator/responseScheduling.js";

export type ChatOrchestratorOptions = Partial<ResponseDelays> & {
  /** Messages kept per room before older ones fold into the digest. */
  maxMessages?: number;
  /** AI messages a room takes between two human messages. */
  maxAIMessages?: number;
  maxConcurrentResponses?: number;
  verboseContextLogging?: boolean;
  /**
   * How long a person's message may go unanswered before "message-unanswered"
   * fires (see UnansweredWatch). 0 turns it off; defaults to UNANSWERED.QUIET_MS.
   */
  unansweredQuietMs?: number;
  /** How often to look again while replies are pending (UNANSWERED.RECHECK_MS). */
  unansweredRecheckMs?: number;
};

type ResolvedOrchestratorOptions = {
  maxMessages: number;
  maxAIMessages: number;
  maxConcurrentResponses: number;
  delays: ResponseDelays;
};

/** A count the orchestrator can't run without: a whole number, at least 1. */
const resolveCount = (
  name: string,
  value: number | undefined,
  fallback: number,
): number => {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(
      `ChatOrchestrator option "${name}" must be a whole number of at least 1, got ${value}`,
    );
  }
  return value;
};

/** A delay in ms. 0 is a real value (the tests run with no delays at all). */
const resolveDelay = (
  name: string,
  value: number | undefined,
  fallback: number,
): number => {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(
      `ChatOrchestrator option "${name}" must be a delay of 0 ms or more, got ${value}`,
    );
  }
  return value;
};

const DELAY_DEFAULTS: ResponseDelays = {
  minUserResponseDelay: DEFAULTS.MIN_USER_RESPONSE_DELAY,
  maxUserResponseDelay: DEFAULTS.MAX_USER_RESPONSE_DELAY,
  minBackgroundDelay: DEFAULTS.MIN_BACKGROUND_DELAY,
  maxBackgroundDelay: DEFAULTS.MAX_BACKGROUND_DELAY,
  minDelayBetweenAI: DEFAULTS.MIN_DELAY_BETWEEN_AI,
  maxDelayBetweenAI: DEFAULTS.MAX_DELAY_BETWEEN_AI,
};

/**
 * Fill in the defaults and reject values the orchestrator can't run with.
 *
 * @throws Error naming the option when a count is below 1 or a delay is
 *   negative or not a number
 */
export const resolveOrchestratorOptions = (
  options: ChatOrchestratorOptions = {},
): ResolvedOrchestratorOptions => {
  const delayNames = Object.keys(DELAY_DEFAULTS) as Array<keyof ResponseDelays>;
  const delays = Object.fromEntries(
    delayNames.map((name) => [
      name,
      resolveDelay(name, options[name], DELAY_DEFAULTS[name]),
    ]),
  ) as ResponseDelays;

  return {
    maxMessages: resolveCount(
      "maxMessages",
      options.maxMessages,
      DEFAULTS.MAX_MESSAGES,
    ),
    maxAIMessages: resolveCount(
      "maxAIMessages",
      options.maxAIMessages,
      DEFAULTS.MAX_AI_MESSAGES,
    ),
    maxConcurrentResponses: resolveCount(
      "maxConcurrentResponses",
      options.maxConcurrentResponses,
      DEFAULTS.MAX_CONCURRENT_RESPONSES,
    ),
    delays,
  };
};
