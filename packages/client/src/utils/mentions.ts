/**
 * UI mention matcher. Unlike the shared single-token parser (ai-configs
 * mentionTokens), this one matches known multi-word display names (e.g.
 * "@Claude Opus 4.8") against a candidate list for highlighting.
 */
import {
  AI_MENTION_MAPPINGS,
  findMentionTokens,
  resolveMentionTarget,
  toMentionHandle,
} from "@ai-chat/ai-configs";
import { DEFAULT_AI_PARTICIPANTS } from "@/config/aiParticipants";
import {
  CHAT_ASSISTANT_MENTION,
  CHAT_ASSISTANT_MENTION_ID,
} from "@/config/chatAssistantMention";
import { normalizeAliasKey } from "@/utils/ai";
import { getModelVoiceKey } from "@/utils/voice";
import type { AiParticipant } from "@/config/aiParticipants";

// A mention ends where its handle can't go on: handles are made of letters,
// digits, "_" and "-", so anything else (punctuation, markdown "**", an em
// dash, an emoji) closes it. "@Theted**" from a bolded mention still chips.
const HANDLE_CONTINUATION_REGEX = /[\p{L}\p{N}_-]/u;

export interface MentionMatch {
  start: number;
  end: number;
  /** The mention as written, "@" included. */
  text: string;
}

// The hyphenated handle (`gpt-6-2-astra`) is what models see and write, so
// it must chip as well as the dotted alias (`gpt-6.2-astra`)
const getParticipantCandidates = ({ name, alias, id }: AiParticipant) => [
  name,
  alias,
  toMentionHandle(alias),
  id,
];

const BASE_MENTION_CANDIDATES = [
  // @Chat isn't a participant, but people and models mention it
  CHAT_ASSISTANT_MENTION.alias,
  ...Object.keys(AI_MENTION_MAPPINGS),
  ...Object.values(AI_MENTION_MAPPINGS),
  ...DEFAULT_AI_PARTICIPANTS.flatMap(getParticipantCandidates),
];

/** Every name a mention may spell, longest first so the fullest one wins. */
const buildMentionCandidates = (
  aiParticipants: AiParticipant[],
  extraCandidates: Array<string | null | undefined>,
): string[] => {
  const values = [
    ...BASE_MENTION_CANDIDATES,
    ...aiParticipants.flatMap(getParticipantCandidates),
    ...extraCandidates,
  ].map((value) => value?.trim());

  return [...new Set(values)]
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => b.length - a.length);
};

const startsWithName = (text: string, name: string): boolean =>
  text.toLowerCase().startsWith(name.toLowerCase()) &&
  !HANDLE_CONTINUATION_REGEX.test(text[name.length] ?? "");

export const findMentionMatches = (
  text: string,
  aiParticipants: AiParticipant[] = [],
  extraCandidates: Array<string | null | undefined> = [],
): MentionMatch[] => {
  // Where an "@" may start a mention (not inside an email or URL) is shared
  // with routing; how far the mention reaches depends on the known names
  const tokens = findMentionTokens(text);
  if (tokens.length === 0) return [];

  const candidates = buildMentionCandidates(aiParticipants, extraCandidates);
  const matches: MentionMatch[] = [];

  for (const { offset } of tokens) {
    // An "@" inside the previous multi-word match belongs to that match
    if (offset < (matches[matches.length - 1]?.end ?? 0)) continue;

    const remaining = text.slice(offset + 1);
    const name = candidates.find((option) => startsWithName(remaining, option));
    if (!name) continue;

    const end = offset + 1 + name.length;
    matches.push({ start: offset, end, text: text.slice(offset, end) });
  }

  return matches;
};

/**
 * Voice key of the model an @mention names (shorthand aliases included), or
 * of @Chat, so the chip can wear its colour. Null for people and unknowns.
 */
export const resolveMentionVoiceKey = (
  mention: string,
  aiParticipants: AiParticipant[] = [],
): string | null => {
  const bare = mention.replace(/^@/, "").trim().toLowerCase();
  if (!bare) return null;
  // Same key @Chat's own messages get (getVoiceKey falls back to the aiId),
  // so the chip matches the colour of its answers
  if (bare === CHAT_ASSISTANT_MENTION.alias.toLowerCase()) {
    return normalizeAliasKey(CHAT_ASSISTANT_MENTION_ID);
  }

  // Route the mention first: a parked model keeps its alias, so the text as
  // written could match the parked participant and take its colour
  const pool = [...aiParticipants, ...DEFAULT_AI_PARTICIPANTS];
  const findByName = (value: string) => {
    const key = normalizeAliasKey(value);
    return key
      ? pool.find(({ id, alias, name }) =>
          [id, alias, name].some((own) => normalizeAliasKey(own) === key),
        )
      : undefined;
  };
  const participant =
    findByName(resolveMentionTarget(bare)) ?? findByName(bare);
  return participant ? getModelVoiceKey(participant) : null;
};
