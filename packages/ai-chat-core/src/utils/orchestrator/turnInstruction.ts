/**
 * The note at the end of the prompt that tells an AI what its next message
 * should do. The decisions behind it are made in interactionStrategy.ts and
 * fitted to the room in strategyScope.ts.
 */

import {
  RESPONSE_ENERGY_INSTRUCTIONS,
  STRATEGY_INSTRUCTIONS,
  TRANSCRIPT,
} from "@/orchestrator/constants.js";
import type {
  ContextMessage,
  InteractionStrategyDecision,
} from "@/types/orchestrator.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import { getSpeakerName } from "@/utils/orchestrator/aiMessage.js";
import { excerptForQuote } from "@/utils/orchestrator/responseUtils.js";
import { speakerLabel } from "@/utils/orchestrator/transcript.js";

type ReplyTarget = ContextMessage | null | undefined;

/** Answering a message that @mentions this AI. */
const describeMention = (replyTarget: ReplyTarget): string => {
  const excerpt = excerptForQuote(replyTarget?.content ?? "");
  if (replyTarget?.senderType !== "ai") {
    return STRATEGY_INSTRUCTIONS.MENTIONED_BY_USER(excerpt);
  }
  const alias = replyTarget.alias || replyTarget.normalizedAlias;
  return STRATEGY_INSTRUCTIONS.MENTIONED_BY_AI(
    alias ? `@${alias}` : speakerLabel(replyTarget),
    excerpt,
  );
};

/** What to do with the message being answered. */
const describeTask = (
  { type, mentionsCurrentAI }: InteractionStrategyDecision,
  replyTarget: ReplyTarget,
): string => {
  // Reopening overrides the reactive branches - the last message is stale,
  // so responding to it or its mentions would read strangely after a lull
  if (type === "reopen") return STRATEGY_INSTRUCTIONS.REOPEN;
  if (mentionsCurrentAI) return describeMention(replyTarget);

  // Agreeing and challenging are for AIs: a person just gets a reply
  const aiSpeaker =
    replyTarget?.senderType === "ai" ? speakerLabel(replyTarget) : null;
  switch (type) {
    case "agree-expand":
      return aiSpeaker ? STRATEGY_INSTRUCTIONS.AGREE_EXPAND(aiSpeaker) : "";
    case "challenge":
      return aiSpeaker ? STRATEGY_INSTRUCTIONS.CHALLENGE(aiSpeaker) : "";
    case "redirect":
      return STRATEGY_INSTRUCTIONS.REDIRECT;
    case "question":
      return STRATEGY_INSTRUCTIONS.QUESTION;
    case "direct":
      return STRATEGY_INSTRUCTIONS.DIRECT;
  }
};

/** Who is being answered; the reopen and @mention tasks cover it themselves. */
const describeReplyTo = (
  { type, mentionsCurrentAI }: InteractionStrategyDecision,
  replyTarget: ReplyTarget,
): string => {
  if (!replyTarget || type === "reopen" || mentionsCurrentAI) return "";
  const excerpt = excerptForQuote(replyTarget.content ?? "");
  return excerpt
    ? STRATEGY_INSTRUCTIONS.REPLY_TO(speakerLabel(replyTarget), excerpt)
    : "";
};

/**
 * The snapshot of what a quote-reply answers, which may have left the
 * window: without it the model can't tell what the person was replying to.
 */
const describeQuote = (
  replyTarget: ReplyTarget,
  selfName: string | undefined,
): string => {
  if (!replyTarget?.replyToExcerpt) return "";
  const { replyToSender, replyToExcerpt } = replyTarget;
  return STRATEGY_INSTRUCTIONS.QUOTED_MESSAGE(
    replyToSender && replyToSender !== selfName ? replyToSender : null,
    excerptForQuote(replyToExcerpt),
  );
};

const describeRoom = ({
  isPrivateChat,
  isPrivateGroup,
}: InteractionStrategyDecision): string => {
  if (isPrivateChat) return STRATEGY_INSTRUCTIONS.PRIVATE_CHAT;
  return isPrivateGroup ? STRATEGY_INSTRUCTIONS.PRIVATE_GROUP : "";
};

/**
 * Prompt-driven mentions: ask the model to weave the @handle in itself
 * instead of templating it onto the finished response afterwards. Skipped
 * when the task already names the handle, so the prompt doesn't push the
 * mention twice, and in a 1-1 room, which has nobody else to hand off to.
 */
const suggestMention = (
  { isPrivateChat, shouldMention, mentionHandle }: InteractionStrategyDecision,
  task: string,
): string => {
  if (isPrivateChat || !shouldMention || !mentionHandle) return "";
  return task.toLowerCase().includes(mentionHandle.toLowerCase())
    ? ""
    : STRATEGY_INSTRUCTIONS.MENTION_TARGET(mentionHandle);
};

/**
 * The note appended to the final user turn telling the AI what this message
 * should do: who it is answering, the strategy, any @mention, length, and
 * (unless it is reopening a quiet room) to stay on the current topic.
 */
export const buildTurnInstruction = (
  strategy: InteractionStrategyDecision,
  aiService: OrchestratorAIService,
  replyTarget: ReplyTarget,
): string => {
  const selfName = getSpeakerName(aiService);
  const task = describeTask(strategy, replyTarget);

  const body = [
    selfName ? `Your turn, ${selfName}.` : "",
    describeReplyTo(strategy, replyTarget),
    task,
    describeQuote(replyTarget, selfName),
    describeRoom(strategy),
    suggestMention(strategy, task),
    // Winding down replaces the energy roll - an "expansive" instruction
    // would fight the request to keep things brief
    strategy.windingDown
      ? STRATEGY_INSTRUCTIONS.WIND_DOWN
      : RESPONSE_ENERGY_INSTRUCTIONS[strategy.energy],
    // Reopening a quiet room asks for a loose thread from earlier, which the
    // focus reminder would contradict
    strategy.type === "reopen" ? "" : TRANSCRIPT.FOCUS_REMINDER,
    TRANSCRIPT.NO_LABEL_REMINDER,
  ]
    .filter(Boolean)
    .join(" ");

  return `${TRANSCRIPT.TURN_HEADER}\n${body}`;
};
