/** Reading commits out of git log and their category out of the subject. */

import { CATEGORY_BY_COMMIT_TYPE } from "./config.js";
import type { Category } from "./config.js";

export type Commit = {
  sha: string;
  subject: string;
  body: string;
  /** From the conventional prefix, or null when it has none we know. */
  category: Category | null;
};

// Control characters, which commit messages don't hold
const FIELD_SEPARATOR = "\x1f";
const RECORD_SEPARATOR = "\x1e";
export const GIT_LOG_FORMAT = "--format=%H%x1f%s%x1f%b%x1e";

const CONVENTIONAL_PREFIX = /^([a-z]+)(?:\([^)]*\))?!?:\s*/i;
const TRAILER = /^(?:co-authored-by|signed-off-by|claude-session):.*$/gim;

const categoryOf = (subject: string): Category | null => {
  const type = CONVENTIONAL_PREFIX.exec(subject)?.[1].toLowerCase();
  return (type && CATEGORY_BY_COMMIT_TYPE.get(type)) || null;
};

/** The subject as a changelog line: no prefix, first letter upper case. */
export const plainSubject = ({ subject, category }: Commit): string => {
  const text = category ? subject.replace(CONVENTIONAL_PREFIX, "") : subject;
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Parses `git log` output written with GIT_LOG_FORMAT. */
export const parseGitLog = (log: string): Commit[] =>
  log
    .split(RECORD_SEPARATOR)
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [sha, subject = "", body = ""] = record.split(FIELD_SEPARATOR);
      return {
        sha,
        subject,
        body: body.replace(TRAILER, "").trim(),
        category: categoryOf(subject),
      };
    });
