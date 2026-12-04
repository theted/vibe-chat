/**
 * The one place that decides what an @mention token is.
 *
 * A token is "@" plus everything up to the next space or "@". Two things
 * that look like one are not: an "@" glued to the text before it is an
 * e-mail address or a URL path (`bob@example.com`, `npm.im/@scope/pkg`), and
 * punctuation or a possessive after the handle is not part of the handle
 * (`@claude,` and `@claude's` both address `claude`).
 *
 * The server, the orchestrator and the client's "did you mean" hint all walk
 * mentions through here, so they agree on who a message addresses.
 */

// Fresh per call: a shared /g regex carries lastIndex between callers
export const createMentionTokenRegex = (): RegExp => /@([^\s@]+)/g;

// An @ glued to one of these is an e-mail or URL path, not a mention
const URL_OR_EMAIL_CHAR_REGEX = /[\w./%+=-]/;
// "claude's," -> handle "claude", suffix "'s,"
const HANDLE_SUFFIX_REGEX = /(?:['’]s)?[.,!?;:'’")\]}]*$/;

export interface MentionToken {
  /** The whole match, "@" included: `@claude's,`. */
  raw: string;
  /** The match without "@": `claude's,`. What a demoted mention becomes. */
  token: string;
  /** Who is addressed, without possessive or trailing punctuation: `claude`. */
  handle: string;
  /** What followed the handle: `'s,`. */
  suffix: string;
  /** Index of the "@" in the text. */
  offset: number;
}

const toMentionToken = (
  raw: string,
  token: string,
  offset: number,
): MentionToken => {
  const suffix = token.match(HANDLE_SUFFIX_REGEX)?.[0] ?? "";
  // A token that is nothing but punctuation keeps it, so it stays findable
  const handle = token.slice(0, token.length - suffix.length) || token;
  return {
    raw,
    token,
    handle,
    suffix: handle === token ? "" : suffix,
    offset,
  };
};

const isMentionAt = (text: string, offset: number): boolean =>
  offset === 0 || !URL_OR_EMAIL_CHAR_REGEX.test(text[offset - 1]);

/** Every @mention in a text, in order. E-mails and URL paths are skipped. */
export const findMentionTokens = (text = ""): MentionToken[] => {
  if (!text?.includes("@")) return [];
  return [...text.matchAll(createMentionTokenRegex())]
    .filter((match) => match[1] && isMentionAt(text, match.index ?? 0))
    .map((match) => toMentionToken(match[0], match[1], match.index ?? 0));
};

/**
 * Rewrite the @mentions in a text. The callback returns the replacement for
 * one mention, or null to leave it as written. E-mails and URL paths are
 * never offered to it.
 */
export const replaceMentions = (
  text: string,
  replace: (mention: MentionToken) => string | null,
): string => {
  if (!text?.includes("@")) return text;
  return text.replace(
    createMentionTokenRegex(),
    (raw: string, token: string, offset: number) => {
      if (!token || !isMentionAt(text, offset)) return raw;
      return replace(toMentionToken(raw, token, offset)) ?? raw;
    },
  );
};
