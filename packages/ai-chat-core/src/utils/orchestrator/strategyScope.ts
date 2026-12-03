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

export type StrategyScope = {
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
  let scoped = strategy;

  // In a 1-1 room there is nobody else to hand off to, so any mention the
  // strategy picked goes before it reaches the prompt
  if (isPrivateChat) {
    scoped = { ...scoped, isPrivateChat: true, ...NO_MENTION };
  }

  // A private group's transcript can name a model that has since been
  // removed (history carries over when the cast changes), so only members
  // are handed the turn
  if (isPrivateGroup) {
    const memberTokens = new Set(roomAIs.map(getMentionTokenForAI));
    const { targetAI } = scoped;
    const targetsOutsider =
      typeof targetAI === "string" && !memberTokens.has(targetAI);
    scoped = {
      ...scoped,
      isPrivateGroup: true,
      ...(targetsOutsider ? NO_MENTION : {}),
    };
  }

  // Reopening replaces the reactive strategies: the last message is stale,
  // so its sender is neither answered nor mentioned
  if (isReopening) {
    scoped = {
      ...scoped,
      type: "reopen",
      shouldMention: false,
      targetAI: null,
    };
  }

  if (isWindingDown) {
    scoped = { ...scoped, windingDown: true };
  }

  return scoped;
};
