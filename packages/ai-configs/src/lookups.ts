import { normalizeAliasKey } from "./aliasUtils.js";
import { AI_MENTION_MAPPINGS } from "./mentionMappings.js";
import { DEFAULT_AI_PARTICIPANTS } from "./participants.js";

/**
 * Key for AI_MENTION_MAPPINGS and AI_EMOJI_LOOKUP: lowercased, trimmed,
 * spaces as hyphens. Looser keys than normalizeAliasKey (which drops every
 * non-alphanumeric), and deliberately not called normalizeAlias: that name
 * means the strict variant everywhere else.
 */
export const normalizeMappingKey = (alias: string): string =>
  alias.toLowerCase().trim().replace(/\s+/g, "-");

/**
 * Own-property read: a plain-object lookup keyed by user text would
 * otherwise answer "constructor" or "toString" with Object.prototype's.
 */
const getOwn = (
  lookup: Record<string, string>,
  key: string,
): string | undefined =>
  Object.prototype.hasOwnProperty.call(lookup, key) ? lookup[key] : undefined;

/**
 * Every alias shows the emoji of the model a mention of it reaches. Routing
 * (resolveMentionTarget) reads AI_MENTION_MAPPINGS before a participant's
 * own alias, so a parked model's alias that now points at its successor
 * shows the successor's emoji, and so does a bare alias like "kimi".
 */
const buildEmojiLookup = (): Record<string, string> => {
  const emojiByAlias = new Map(
    DEFAULT_AI_PARTICIPANTS.map((participant) => [
      normalizeMappingKey(participant.alias),
      participant.emoji,
    ]),
  );
  const lookup: Record<string, string> = Object.fromEntries(emojiByAlias);

  for (const [alias, canonical] of Object.entries(AI_MENTION_MAPPINGS)) {
    const emoji = emojiByAlias.get(normalizeMappingKey(canonical));
    if (emoji) lookup[normalizeMappingKey(alias)] = emoji;
  }

  return lookup;
};

/**
 * Emoji lookup by normalized alias/provider name.
 * Used for quick emoji resolution from user mentions.
 */
export const AI_EMOJI_LOOKUP: Record<string, string> = buildEmojiLookup();

/**
 * Resolve emoji from alias
 */
export const resolveEmoji = (alias: string): string => {
  const normalized = normalizeMappingKey(alias);

  const directMatch = getOwn(AI_EMOJI_LOOKUP, normalized);
  if (directMatch) return directMatch;

  const aliasKey = Object.keys(AI_EMOJI_LOOKUP).find((key) =>
    normalized.includes(key),
  );
  return aliasKey ? AI_EMOJI_LOOKUP[aliasKey] : "🤖";
};

// Strict-normalized mapping keys so tokens with stray punctuation
// ("chatgpt," / "GPT-4!") still resolve. Reversed: first mapping wins.
const STRICT_MENTION_LOOKUP = new Map(
  Object.entries(AI_MENTION_MAPPINGS)
    .reverse()
    .map(([key, target]) => [normalizeAliasKey(key), target]),
);

/** The mapping for a token: exact key first, then ignoring punctuation. */
const findMentionTarget = (token: string): string | undefined =>
  getOwn(AI_MENTION_MAPPINGS, normalizeMappingKey(token)) ??
  STRICT_MENTION_LOOKUP.get(normalizeAliasKey(token));

/**
 * Resolve a single mention token (without the "@") to its canonical
 * participant alias via AI_MENTION_MAPPINGS, e.g. "chatgpt" -> "gpt-5.5".
 * Returns the token unchanged when no mapping exists, so exact aliases
 * and usernames pass through.
 */
export const resolveMentionTarget = (token: string): string =>
  findMentionTarget(token) ?? token;

/**
 * Whether a mention token is in the alias vocabulary (AI_MENTION_MAPPINGS),
 * loosely matched like resolveMentionTarget. Known aliases name a model on
 * purpose, even a parked one, so they are never "corrected" to a near handle.
 */
export const isKnownMentionAlias = (token: string): boolean =>
  findMentionTarget(token) !== undefined;
