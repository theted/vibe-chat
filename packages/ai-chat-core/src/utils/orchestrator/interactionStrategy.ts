/**
 * How an AI answers a message: the angle it takes, how long it writes, and
 * whether it @mentions the speaker. turnInstruction.ts puts the decision
 * into words for the model.
 */

import {
  CONTEXT_LIMITS,
  MENTION_CONFIG,
  RESPONSE_ENERGY_WEIGHTS,
  STRATEGY_ADJUSTMENTS,
  STRATEGY_WEIGHTS,
  type ResponseEnergy,
} from "@/orchestrator/constants.js";
import type {
  ContextMessage,
  InteractionStrategyDecision,
  MentionTarget,
} from "@/types/orchestrator.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import { pickWeighted } from "@/utils/orchestrator/random.js";

type StrategyOption = Pick<InteractionStrategyDecision, "type" | "weight">;

type FindAIFromContextMessage = (
  message: ContextMessage,
) => OrchestratorAIService | null | undefined;

type GetMentionTokenForAI = (
  ai: OrchestratorAIService,
) => string | null | undefined;

const DIRECT_RESPONSE: StrategyOption = {
  type: "direct",
  weight: STRATEGY_WEIGHTS.DIRECT_RESPONSE,
};

const ENERGY_ODDS = Object.entries(RESPONSE_ENERGY_WEIGHTS) as Array<
  [ResponseEnergy, number]
>;

/**
 * Roll a strategy. AIs talking among themselves debate and build on each
 * other more, and a long run of AI messages makes a new angle or a question
 * likelier.
 */
const pickStrategy = (
  isBackgroundReplyToAI: boolean,
  isLongAIRun: boolean,
): StrategyOption => {
  const boost = (applies: boolean, amount: number) => (applies ? amount : 0);
  const options: StrategyOption[] = [
    {
      type: "agree-expand",
      weight:
        STRATEGY_WEIGHTS.AGREE_AND_EXPAND +
        boost(
          isBackgroundReplyToAI,
          STRATEGY_ADJUSTMENTS.AI_MESSAGE_BACKGROUND_AGREE,
        ),
    },
    {
      type: "challenge",
      weight:
        STRATEGY_WEIGHTS.CHALLENGE_AND_DEBATE +
        boost(
          isBackgroundReplyToAI,
          STRATEGY_ADJUSTMENTS.AI_MESSAGE_BACKGROUND_CHALLENGE,
        ),
    },
    {
      type: "redirect",
      weight:
        STRATEGY_WEIGHTS.REDIRECT_TOPIC +
        boost(isLongAIRun, STRATEGY_ADJUSTMENTS.MANY_AI_MESSAGES_REDIRECT),
    },
    {
      type: "question",
      weight:
        STRATEGY_WEIGHTS.ASK_QUESTION +
        boost(isLongAIRun, STRATEGY_ADJUSTMENTS.MANY_AI_MESSAGES_QUESTION),
    },
    DIRECT_RESPONSE,
  ];
  return pickWeighted(options, ({ weight }) => weight) ?? DIRECT_RESPONSE;
};

/** Sampled so length varies: quips and longer riffs, not uniform replies. */
const pickEnergy = (): ResponseEnergy =>
  pickWeighted(ENERGY_ODDS, ([, odds]) => odds)?.[0] ?? "normal";

/** The person who wrote the message, under the name they are known by. */
const toUserTarget = ({
  alias,
  displayName,
  sender,
}: ContextMessage): MentionTarget | null => {
  const name = (alias || displayName || sender || "").trim().replace(/^@/, "");
  return name
    ? { type: "user", alias: name, displayName: displayName || name }
    : null;
};

/** The literal @handle the model should write, original casing kept. */
const toHandle = (target: MentionTarget): string | null => {
  const name = (
    typeof target === "string" ? target : target.displayName || target.alias
  ).trim();
  if (!name) return null;
  return name.startsWith("@") ? name : `@${name}`;
};

/**
 * Decide how an AI answers `replyTarget` - the message it was scheduled to
 * answer, which defaults to the latest one in `context`. Newer messages may
 * have arrived since scheduling; the strategy and any @mention still follow
 * the reply target so the AI answers the right speaker.
 */
export const determineInteractionStrategy = (
  aiService: OrchestratorAIService,
  context: ContextMessage[],
  isUserResponse: boolean,
  findAIFromContextMessage: FindAIFromContextMessage,
  getMentionTokenForAI: GetMentionTokenForAI,
  replyTarget?: ContextMessage | null,
): InteractionStrategyDecision => {
  const recentMessages = context.slice(
    -CONTEXT_LIMITS.RECENT_MESSAGES_FOR_STRATEGY,
  );
  const aiMessageCount = recentMessages.filter(
    ({ senderType }) => senderType === "ai",
  ).length;
  const answered = replyTarget ?? recentMessages.at(-1);
  const isReplyToAI = answered?.senderType === "ai";
  const mentionsCurrentAI =
    answered?.mentionsNormalized?.includes(aiService.normalizedAlias ?? "") ??
    false;

  const strategy = mentionsCurrentAI
    ? DIRECT_RESPONSE
    : pickStrategy(
        isReplyToAI && !isUserResponse,
        aiMessageCount >= STRATEGY_ADJUSTMENTS.MANY_AI_MESSAGES_THRESHOLD,
      );
  const energy = pickEnergy();

  // Only ever the speaker being answered - suggesting anyone else is how
  // replies ended up addressed to the wrong AI
  let targetAI: MentionTarget | null = null;
  if (answered?.senderType === "user") {
    targetAI = toUserTarget(answered);
  } else if (isReplyToAI && !mentionsCurrentAI && energy !== "terse") {
    // Not when that AI asked us: the reply already reaches it, and a mention
    // back would summon it again and start a two-AI ping-pong. Terse replies
    // read as quick reactions, so they skip the optional mention too.
    const speaker = findAIFromContextMessage(answered);
    if (
      speaker &&
      speaker.id !== aiService.id &&
      Math.random() < MENTION_CONFIG.RANDOM_MENTION_PROBABILITY
    ) {
      targetAI = getMentionTokenForAI(speaker) || null;
    }
  }

  return {
    ...strategy,
    shouldMention: targetAI !== null,
    targetAI,
    mentionHandle: targetAI && toHandle(targetAI),
    mentionsCurrentAI,
    energy,
    windingDown: false,
  };
};
