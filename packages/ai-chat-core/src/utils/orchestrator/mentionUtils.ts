/**
 * Reading and rewriting the @mentions in a message. What counts as a mention
 * is decided in ai-configs (mentionTokens.ts); here each one is resolved to
 * the key it routes by.
 */

import {
  findMentionTokens,
  normalizeAliasKey,
  replaceMentions,
  resolveMentionTarget,
  suggestMentionHandle,
} from "@ai-chat/ai-configs";
import { MENTION_LIMITS } from "@/orchestrator/constants.js";

/**
 * The canonical key a mention handle routes by: generic aliases resolve to
 * their participant alias first (`chatgpt` -> the GPT flagship), then
 * everything but letters and digits is dropped.
 */
const toMentionKey = (handle: string): string =>
  normalizeAliasKey(resolveMentionTarget(handle));

/**
 * Parse @mentions from message content.
 * Returns raw mentions plus normalized targets: generic aliases are resolved
 * to canonical participant aliases first (e.g. "@chatgpt" -> "gpt55"), so
 * mention targeting works for the whole alias vocabulary, not just exact
 * participant aliases. E-mail addresses and URL paths are not mentions, and
 * `@claude's` addresses `claude` (see ai-configs mentionTokens).
 */
export const parseMentions = (
  content = "",
): { mentions: string[]; normalized: string[] } => {
  const tokenByKey = new Map<string, string>();
  for (const { token, handle } of findMentionTokens(content)) {
    const key = toMentionKey(handle);
    if (key && !tokenByKey.has(key)) tokenByKey.set(key, token);
  }
  return {
    mentions: [...tokenByKey.values()],
    normalized: [...tokenByKey.keys()],
  };
};

/**
 * Whether a response actually @mentions the given handle (as a mention
 * token, not just the bare name). Used for prompt-driven mention telemetry:
 * the MENTION_TARGET instruction lets the model skip forced mentions, and
 * this measures how often it follows through.
 */
export const responseIncludesMention = (
  response: string,
  mentionHandle: string,
): boolean => {
  // Same alias-resolution pipeline parseMentions applies to response tokens,
  // so "@chatgpt" in the response matches a "@GPT" target and vice versa
  const targetKey = toMentionKey(mentionHandle.replace(/^@/, ""));
  return parseMentions(response).normalized.includes(targetKey);
};

/**
 * Demote the @mentions that `shouldDemote` picks out to plain text (the
 * token without its "@"). Used for mentions that would misfire: the AI's own
 * handle, and AIs that are not in the room to answer.
 *
 * @param shouldDemote given the mention's routing key (see toMentionKey)
 */
export const stripAIMentions = (
  response = "",
  shouldDemote: (mentionKey: string) => boolean,
): string =>
  replaceMentions(response, ({ token, handle }) => {
    const key = toMentionKey(handle);
    return key && shouldDemote(key) ? token : null;
  });

/**
 * Rewrite near-miss @mentions in an AI reply to the handle they meant
 * (`@gpt-6-2-astr` -> `@gpt-6-2-astra`), so the mention routes and the next
 * model copies the right spelling. Nobody can be asked "did you mean" on an
 * AI's behalf, so this only fires when suggestMentionHandle finds exactly
 * one close handle; spellings that already route loosely are left as written.
 * `handles` should hold people's names too, so a person is never "corrected"
 * into a model.
 */
export const correctNearMissMentions = (
  response = "",
  handles: readonly string[],
): string => {
  if (handles.length === 0) return response;

  return replaceMentions(response, ({ handle, suffix }) => {
    const suggestion = suggestMentionHandle(handle, handles);
    return suggestion ? `@${suggestion}${suffix}` : null;
  });
};

/**
 * Keep at most `maxUniqueMentions` people @mentioned, each only once: later
 * repeats of the same handle and any extra handles become plain names.
 * Aliases resolve first, so "@chatgpt" and "@GPT" count as the same target.
 * E-mail addresses are not mentions and never use up the allowance.
 */
export const limitMentionsInResponse = (
  response = "",
  maxUniqueMentions: number = MENTION_LIMITS.MAX_UNIQUE_PER_RESPONSE,
): string => {
  if (maxUniqueMentions < 1) return response;

  const seenMentions = new Set<string>();
  return replaceMentions(response, ({ token, handle }) => {
    const key = toMentionKey(handle);
    if (!key) return null;
    if (seenMentions.has(key) || seenMentions.size >= maxUniqueMentions) {
      return token;
    }
    seenMentions.add(key);
    return null;
  });
};
