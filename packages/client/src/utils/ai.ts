/**
 * Client-side AI helpers.
 *
 * resolveEmoji here deliberately differs from the @ai-chat/ai-configs
 * version: it does prefix matching over the emoji lookup, longest key first,
 * while the shared version does substring matching.
 */
import { AI_EMOJI_LOOKUP, normalizeAliasKey } from "@ai-chat/ai-configs";

export { normalizeAliasKey };

const DEFAULT_EMOJI = "🤖";
const KEYS_LONGEST_FIRST = Object.keys(AI_EMOJI_LOOKUP).sort(
  (a, b) => b.length - a.length,
);

export const resolveEmoji = (value?: string | number | null): string => {
  const normalized = normalizeAliasKey(value);
  if (!normalized) return DEFAULT_EMOJI;

  const key = AI_EMOJI_LOOKUP[normalized]
    ? normalized
    : KEYS_LONGEST_FIRST.find((prefix) => normalized.startsWith(prefix));
  return key ? AI_EMOJI_LOOKUP[key] : DEFAULT_EMOJI;
};
