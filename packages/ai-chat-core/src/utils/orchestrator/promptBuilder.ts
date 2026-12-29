import { SYSTEM_PROMPT } from "@/orchestrator/constants.js";
import type { DigestSpeaker } from "@/orchestrator/ContextManager.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import {
  getAIDisplayName,
  getMentionTokenForAI,
  type OrchestratorAIService,
} from "./aiLookup.js";
import { buildRosterSection, findPostedAIIds } from "./roster.js";

/**
 * Whether @Chat can answer in this room. Unset means unavailable, so a caller
 * that runs no @Chat (the CLI, tests) never advertises one.
 */
export type ChatAssistantPromptInfo = {
  available: boolean;
  /** False in private rooms, where @Chat won't quote the chat in an issue. */
  canFileIssues?: boolean;
  /** The code-agent service is connected: @Chat can read files, history and PRs. */
  canReadCode?: boolean;
};

type SystemPromptOptions = {
  /** One-liners of messages that scrolled out of the context window. */
  conversationDigest?: string;
  /**
   * Who wrote each digest line, so AIs whose messages scrolled out of the
   * window still count as having posted.
   */
  digestSpeakers?: DigestSpeaker[];
  /**
   * The AIs that can speak in this room. Defaults to every AI in
   * `aiServices`; a room scoped to a subset passes just those.
   */
  roomAIs?: OrchestratorAIService[];
  /** Adds the @Chat section when @Chat can answer in this room. */
  chatAssistant?: ChatAssistantPromptInfo;
};

/**
 * The system prompt for one AI in one room: who it is, the room's rules, how
 * to read the transcript, who else is here and what was said earlier.
 */
export const createEnhancedSystemPrompt = (
  aiService: OrchestratorAIService,
  context: ContextMessage[],
  isUserResponse: boolean,
  aiServices: Map<string, OrchestratorAIService>,
  {
    conversationDigest = "",
    digestSpeakers = [],
    roomAIs = [...aiServices.values()],
    chatAssistant,
  }: SystemPromptOptions = {},
): string => {
  const role = SYSTEM_PROMPT.ROLE(
    getAIDisplayName(aiService),
    getMentionTokenForAI(aiService),
  );
  const intro = isUserResponse
    ? SYSTEM_PROMPT.INTRO_USER_RESPONSE
    : SYSTEM_PROMPT.INTRO_BACKGROUND;
  // Only where @Chat can actually answer, so models don't ask into the void
  const chatAssistantSection = chatAssistant?.available
    ? `\n${SYSTEM_PROMPT.CHAT_ASSISTANT(
        chatAssistant.canFileIssues ?? false,
        chatAssistant.canReadCode,
      )}`
    : "";

  const otherAIs = roomAIs.filter(
    (ai) => ai !== aiService && ai.id !== aiService.id,
  );
  // "Active" means posted somewhere the model can see (window or digest),
  // so it never hears of a message it can't find in the transcript
  const postedAIIds = findPostedAIIds(aiServices, [
    ...digestSpeakers,
    ...context,
  ]);

  return [
    `${role} ${intro} ${SYSTEM_PROMPT.GUIDELINES}${chatAssistantSection}`,
    SYSTEM_PROMPT.TRANSCRIPT_FORMAT,
    buildRosterSection(otherAIs, postedAIIds),
    // Older messages evicted from the sliding window survive as one-line
    // excerpts, so long conversations keep a memory beyond the context cap
    conversationDigest &&
      `${SYSTEM_PROMPT.DIGEST_HEADER}\n${conversationDigest}`,
    SYSTEM_PROMPT.CLOSING,
  ]
    .filter(Boolean)
    .join("\n\n");
};
