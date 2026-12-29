/**
 * Tidying a raw model reply before it is posted.
 */

import { getUsernameHandles } from "@ai-chat/ai-configs";
import type { ContextMessage } from "@/types/orchestrator.js";
import {
  findAIByNormalizedAlias,
  getMentionTokenForAI,
  type OrchestratorAIService,
} from "@/utils/orchestrator/aiLookup.js";
import { replaceLongDashes } from "@/utils/orchestrator/dashes.js";
import {
  correctNearMissMentions,
  limitMentionsInResponse,
  stripAIMentions,
} from "@/utils/orchestrator/mentionUtils.js";
import { stripOwnSpeakerLabel } from "@/utils/orchestrator/transcript.js";

type AIServiceMap = Map<string, OrchestratorAIService>;

/**
 * Handles a reply may address: every loaded AI, plus the people speaking in
 * the transcript, so a person's name is never corrected into a model's.
 */
const getKnownHandles = (
  aiServices: AIServiceMap,
  context: ContextMessage[],
): string[] => {
  const aiHandles = [...aiServices.values()].map(getMentionTokenForAI);
  const people = context
    .filter((message) => message.senderType === "user")
    .flatMap(({ sender }) => (sender ? getUsernameHandles(sender) : []));
  return [...new Set([...aiHandles, ...people])].filter(
    (handle): handle is string => Boolean(handle),
  );
};

type CleanupOptions = {
  aiServices: AIServiceMap;
  context: ContextMessage[];
  /** Whether the reply may @mention this AI (it is in the room to answer). */
  canAddress: (target: OrchestratorAIService) => boolean;
};

/**
 * Drop a "[Name]" label copied from the transcript, swap em dashes for
 * " - ", fix near-miss handles (`@gpt-6-2-astr`), mention each target at
 * most once (MENTION_LIMITS caps how many), and demote mentions that would
 * misfire: the AI's own handle, and any AI that isn't there to answer.
 */
export const cleanResponse = (
  response: string,
  author: OrchestratorAIService,
  { aiServices, context, canAddress }: CleanupOptions,
): string => {
  const withoutLabel = stripOwnSpeakerLabel(response, author).trim();
  const corrected = correctNearMissMentions(
    replaceLongDashes(withoutLabel),
    getKnownHandles(aiServices, context),
  );
  const withoutMisfires = stripAIMentions(corrected, (token) => {
    // A token that resolves to no AI is a person's handle and keeps its @
    const target = findAIByNormalizedAlias(aiServices, token);
    if (!target) return false;
    return target.id === author.id || !canAddress(target);
  });
  return limitMentionsInResponse(withoutMisfires);
};
