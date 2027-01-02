/** Changelog categories and the limits of the Claude call. */

/** In the order the changelog lists them. */
export const CATEGORIES = {
  features: { emoji: "✨", title: "Features" },
  fixes: { emoji: "🐛", title: "Fixes" },
  performance: { emoji: "⚡", title: "Performance" },
  refactoring: { emoji: "♻️", title: "Refactoring" },
  docs: { emoji: "📝", title: "Docs" },
  tests: { emoji: "🧪", title: "Tests" },
  ci: { emoji: "👷", title: "CI" },
  chores: { emoji: "🧹", title: "Chores" },
  // For commits without a known prefix that Claude didn't sort
  other: { emoji: "📦", title: "Other changes" },
} as const;

export type Category = keyof typeof CATEGORIES;

export const CATEGORY_ORDER = Object.keys(CATEGORIES) as Category[];

/** What Claude may choose from: everything but the catch-all. */
export const SUMMARY_CATEGORIES = [
  "features",
  "fixes",
  "performance",
  "refactoring",
  "docs",
  "tests",
  "ci",
  "chores",
] as const satisfies readonly Category[];

/** Conventional commit types. A Map, so "constructor:" is not a known type. */
export const CATEGORY_BY_COMMIT_TYPE: ReadonlyMap<string, Category> = new Map([
  ["feat", "features"],
  ["fix", "fixes"],
  ["perf", "performance"],
  ["refactor", "refactoring"],
  ["style", "refactoring"],
  ["docs", "docs"],
  ["test", "tests"],
  ["ci", "ci"],
  ["build", "chores"],
  ["chore", "chores"],
]);

export const SUMMARY_MODEL = "claude-haiku-5-5";
// Thinking counts towards it; a 133-commit week needs a few thousand
export const SUMMARY_MAX_TOKENS = 32_000;
export const SUMMARY_TIMEOUT_MS = 3 * 60 * 1000;
// Enough for the why of a commit; the rest is detail a changelog drops
export const MAX_COMMIT_BODY_CHARS = 500;
