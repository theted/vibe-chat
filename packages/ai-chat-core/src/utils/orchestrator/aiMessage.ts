/**
 * The message an AI posts, built from its service record.
 */

import { MESSAGE_PRIORITY } from "@/orchestrator/constants.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import { toReplyFields } from "@/utils/orchestrator/quoteReplies.js";

/** The name an AI speaks under in the room. */
export const getSpeakerName = (ai: OrchestratorAIService): string | undefined =>
  ai.displayName || ai.name;

type AIMessageParts = {
  aiId: string;
  roomId: string;
  content: string;
  /** The message this one quote-replies to, if any. */
  quoted?: ContextMessage | null;
  /** Answers a person (delivered before background chatter). */
  isUserResponse: boolean;
};

export const buildAIMessage = (
  ai: OrchestratorAIService,
  { aiId, roomId, content, quoted, isUserResponse }: AIMessageParts,
): ContextMessage => {
  const speakerName = getSpeakerName(ai);
  return {
    sender: speakerName,
    displayName: speakerName,
    alias: ai.alias,
    normalizedAlias: ai.normalizedAlias,
    content,
    senderType: "ai",
    roomId,
    aiId,
    aiName: speakerName,
    modelKey: ai.config?.modelKey,
    modelId: ai.service?.getModel?.() || ai.config?.modelKey,
    providerKey: ai.config?.providerKey,
    ...(quoted ? toReplyFields(quoted) : {}),
    priority: isUserResponse
      ? MESSAGE_PRIORITY.AI_USER_RESPONSE
      : MESSAGE_PRIORITY.AI_BACKGROUND,
  };
};
