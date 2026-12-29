/**
 * Fitting an interaction strategy to the room it will be used in. The
 * strategy is chosen from the conversation alone; these rules then take out
 * what the room can't support.
 */

import type { InteractionStrategyDecision } from "@/types/orchestrator.js";
import {
  getMentionTokenForAI,
  type OrchestratorAIService,
} from "@/utils/orchestrator/aiLookup.js";

type StrategyScope = {
  /** 1-1 room: there is no other AI to address. */
  isPrivateChat: boolean;
  /** Private group: only its members may be addressed. */
  isPrivateGroup: boolean;
  /** The AIs in the room. */
  roomAIs: OrchestratorAIService[];
  /** A casual restart of a quiet room rather than a reply. */
  isReopening: boolean;
  /** The room's budget is nearly spent: keep it brief and closing. */
  isWindingDown: boolean;
};

const NO_MENTION = {
  shouldMention: false,
  mentionHandle: null,
  targetAI: null,
} as const;

/**
 * @returns the strategy without the mentions the room can't support, marked
 *   with the kind of room it is for
 */
export const scopeStrategy = (
  strategy: InteractionStrategyDecision,
  {
    isPrivateChat,
    isPrivateGroup,
    roomAIs,
    isReopening,
    isWindingDown,
  }: StrategyScope,
): InteractionStrategyDecision => {
  const { targetAI } = strategy;
  // A private group's transcript can name a model that has since been
  // removed (history carries over when the cast changes), so only members
  // are handed the turn
  const targetsOutsider =
    isPrivateGroup &&
    typeof targetAI === "string" &&
    !roomAIs.some((ai) => getMentionTokenForAI(ai) === targetAI);
  // In a 1-1 room there is nobody else to hand off to, and reopening a quiet
  // room answers no one: the last message there is stale
  const dropsMention = isPrivateChat || isReopening || targetsOutsider;

  return {
    ...strategy,
    ...(dropsMention && NO_MENTION),
    ...(isPrivateChat && { isPrivateChat }),
    ...(isPrivateGroup && { isPrivateGroup }),
    ...(isReopening && { type: "reopen" }),
    ...(isWindingDown && { windingDown: true }),
  };
};
