/**
 * String Utility Functions
 *
 * Common string manipulation functions used across the orchestrator and services.
 */

import {
  findMentionTokens,
  normalizeAliasKey,
  parseBooleanFlag,
  resolveMentionTarget,
  toMentionHandle,
} from "@ai-chat/ai-configs";

/**
 * Normalize an alias/name to lowercase alphanumeric characters only
 * Used for consistent comparison of participant names and mentions
 */
export const normalizeAlias = normalizeAliasKey;

/**
 * Convert a value to a mention-friendly alias format
 * Preserves hyphens but removes other special characters
 */
export const toMentionAlias = toMentionHandle;

/**
 * Parse boolean from environment variable string
 * Returns true for: "1", "true", "yes", "on" (case insensitive)
 */
export const parseBooleanEnvFlag = (value?: string | null): boolean =>
  parseBooleanFlag(value);

/**
 * Safely get environment variable value
 */
export const getEnvFlag = (name: string): string | undefined => {
  if (typeof process === "undefined" || !process?.env) {
    return undefined;
  }
  return process.env[name];
};

/**
 * The canonical key a mention handle routes by: generic aliases resolve to
 * their participant alias first (`chatgpt` -> the GPT flagship), then
 * everything but letters and digits is dropped.
 */
export const toMentionKey = (handle: string): string =>
  normalizeAlias(resolveMentionTarget(handle));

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
  const mentions: string[] = [];
  const normalized: string[] = [];

  for (const { token, handle } of findMentionTokens(content)) {
    const key = toMentionKey(handle);
    if (key && !normalized.includes(key)) {
      mentions.push(token);
      normalized.push(key);
    }
  }

  return { mentions, normalized };
};
