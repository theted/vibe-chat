/**
 * What a person may call themselves, shared by the login form and the server
 * so they can't disagree.
 *
 * Letters of any language, digits, "_" and "-", with single spaces between
 * words. A name goes into room ids (`private:<username>:<aiId>`), transcript
 * labels and @mentions, so ":" and "+", brackets, line breaks and other
 * punctuation stay out.
 */

export const USERNAME_MAX_LENGTH = 50;

export const USERNAME_RULE = `Use letters, numbers, spaces, - and _, up to ${USERNAME_MAX_LENGTH} characters.`;

// Some scripts stack marks on a letter; more than a few is only used to
// scribble over the lines around a name
const USERNAME_PATTERN =
  /^[\p{L}\p{N}_-]\p{M}{0,3}(?: ?[\p{L}\p{N}_-]\p{M}{0,3})*$/u;
// Letters that draw nothing, so a name could be blank or pass for another
const INVISIBLE_REGEX = /\p{Default_Ignorable_Code_Point}/u;

/**
 * The one spelling a name is stored and compared under: trimmed, one space
 * between words, and "å" as a single character however it was typed.
 */
export const normalizeUsername = (name: string): string =>
  name.normalize("NFC").trim().replace(/\s+/g, " ");

/** Whether a normalized name follows the rule. */
export const isValidUsername = (name: string): boolean =>
  name.length <= USERNAME_MAX_LENGTH &&
  USERNAME_PATTERN.test(name) &&
  !INVISIBLE_REGEX.test(name);

/**
 * What an @mention of this person may start with. A mention token ends at a
 * space, so "@Ada Lovelace" is read as "@Ada"; without the first word among
 * the known handles it could be "corrected" into a model's.
 */
export const getUsernameHandles = (name: string): string[] => [
  ...new Set([name, name.split(" ")[0]]),
];
