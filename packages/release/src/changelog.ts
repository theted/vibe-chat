/** Turning commits, and Claude's summary of them, into the release notes. */

import { CATEGORIES, CATEGORY_ORDER } from "./config.js";
import type { Category } from "./config.js";
import { plainSubject } from "./commits.js";
import type { Commit } from "./commits.js";
import type { SummaryEntry } from "./summary.js";

export type ChangelogEntry = {
  category: Category;
  text: string;
  commits: Commit[];
};

const SHORT_SHA_LENGTH = 7;
const ZERO_WIDTH_SPACE = "\u200b";

/** One entry per commit, from its own subject. */
export const entriesFromCommits = (
  commits: readonly Commit[],
): ChangelogEntry[] =>
  commits.map((commit) => ({
    category: commit.category ?? "other",
    text: plainSubject(commit),
    commits: [commit],
  }));

/** Claude's category, unless every prefix among the commits contradicts it. */
const resolveCategory = (
  category: Category,
  commits: readonly Commit[],
): Category => {
  const prefixed = commits.flatMap((commit) => commit.category ?? []);
  return prefixed.length === 0 || prefixed.includes(category)
    ? category
    : prefixed[0];
};

/**
 * Checks Claude's entries against the commits: each commit counts once,
 * numbers that don't exist are dropped, and a commit no entry mentions is
 * added under its own subject.
 */
export const entriesFromSummary = (
  summary: readonly SummaryEntry[],
  commits: readonly Commit[],
): ChangelogEntry[] => {
  const unclaimed = new Set(commits);
  const claim = (position: number): Commit[] => {
    const commit = commits[position - 1];
    return commit && unclaimed.delete(commit) ? [commit] : [];
  };
  const entries = summary
    .map(({ category, text, commits: positions }) => {
      const claimed = text.trim() ? positions.flatMap(claim) : [];
      return {
        category: resolveCategory(category, claimed),
        text: text.trim(),
        commits: claimed,
      };
    })
    .filter((entry) => entry.commits.length > 0);
  return [...entries, ...entriesFromCommits([...unclaimed])];
};

/** Whether the release adds a feature, which decides the version bump. */
export const hasFeature = (entries: readonly ChangelogEntry[]): boolean =>
  entries.some(
    ({ category, commits }) =>
      category === "features" ||
      commits.some((commit) => commit.category === "features"),
  );

/**
 * One line of text that is safe in a release: "@chat" must not notify the
 * GitHub user of that name, and "<name>" must not vanish as an HTML tag.
 */
const toMarkdownLine = (text: string): string =>
  text
    .replace(/\s+/g, " ")
    .replace(/@(?=\w)/g, `@${ZERO_WIDTH_SPACE}`)
    .split("`")
    .map((part, index) => (index % 2 ? part : part.replace(/</g, "&lt;")))
    .join("`");

const renderEntry = (
  { text, commits }: ChangelogEntry,
  repoUrl: string,
): string => {
  const links = commits.map(
    ({ sha }) =>
      `[${sha.slice(0, SHORT_SHA_LENGTH)}](${repoUrl}/commit/${sha})`,
  );
  return `  - ${toMarkdownLine(text)} (${links.join(", ")})`;
};

/** The release notes: a list of categories, each with its list of changes. */
export const renderChangelog = (
  entries: readonly ChangelogEntry[],
  {
    repoUrl,
    previousVersion,
    version,
  }: { repoUrl: string; previousVersion: string; version: string },
): string => {
  const sections = CATEGORY_ORDER.flatMap((category) => {
    const inCategory = entries.filter((entry) => entry.category === category);
    if (inCategory.length === 0) return [];
    const { emoji, title } = CATEGORIES[category];
    return [
      `- ${emoji} **${title}**`,
      ...inCategory.map((entry) => renderEntry(entry, repoUrl)),
    ];
  });
  return [
    ...sections,
    "",
    `**All changes:** [${previousVersion}...${version}](${repoUrl}/compare/${previousVersion}...${version})`,
    "",
  ].join("\n");
};
