import { CONTEXT_LIMITS } from "@/orchestrator/constants.js";
import type { ServiceResponse } from "@/types/index.js";

/**
 * Shorten a message for quoting inside prompt instructions.
 */
export const excerptForQuote = (
  text: string,
  maxLength: number = CONTEXT_LIMITS.QUOTE_EXCERPT_LENGTH,
): string => {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
};

export const truncateResponse = (
  response: string | ServiceResponse | null | undefined,
): string => {
  const content =
    response && typeof response === "object" && "content" in response
      ? response.content
      : response;

  if (!content || typeof content !== "string") {
    return "";
  }

  // Sentence ends: punctuation followed by whitespace. The reply is cut at
  // the end of the last sentence kept and sliced from the original string,
  // so the newlines, lists and code fences before the cut survive intact.
  const sentenceEnds = [...content.matchAll(/[.!?](?=\s+\S)/g)];
  if (sentenceEnds.length < CONTEXT_LIMITS.MAX_SENTENCES) {
    return content.trim();
  }

  const lastKept = sentenceEnds[CONTEXT_LIMITS.MAX_SENTENCES - 1];
  return content.slice(0, (lastKept.index ?? 0) + 1).trim();
};
