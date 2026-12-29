/** What an answer refers to: the code it cites and the issues it filed. */
import path from "path";

import type { CodeSnippet } from "../codeSearch.js";
import type { CreatedIssue, PostedComment } from "../github/githubIssues.js";

export type AnswerContext = {
  id: number;
  relativePath: string;
  startLine: number | null;
  endLine: number | null;
  content: string;
  score: number | null;
};

/**
 * The room must get the link to anything filed or commented, even if the
 * model's answer forgot it or came back empty.
 */
export const ensureIssueLinks = (
  answer: string,
  issues: CreatedIssue[],
  comments: PostedComment[],
): string => {
  const missingLines = [
    ...issues.map(({ number, url }) => ({ url, action: `Filed #${number}` })),
    ...comments.map(({ issueNumber, url }) => ({
      url,
      action: `Commented on #${issueNumber}`,
    })),
  ]
    .filter(({ url }) => !answer.includes(url))
    .map(({ url, action }) => `${action}: ${url}`);
  if (missingLines.length === 0) return answer;
  return [answer, ...missingLines].filter(Boolean).join("\n");
};

/**
 * Keeps only the files the answer actually names, one entry per file, so the
 * Sources list reflects what the answer relied on - not every chunk the agent
 * happened to retrieve along the way. The model sometimes drops the directory
 * (`ResponseScheduler.ts`), so a backticked basename counts too.
 */
export const selectCitedSources = (
  answer: string,
  snippets: CodeSnippet[],
): AnswerContext[] => {
  const isCited = (relativePath: string) =>
    answer.includes(relativePath) ||
    answer.includes(`\`${path.basename(relativePath)}\``);
  const isFirstOfFile = ({ relativePath }: CodeSnippet, index: number) =>
    snippets.findIndex((other) => other.relativePath === relativePath) ===
    index;
  return snippets
    .filter(isFirstOfFile)
    .filter(({ relativePath }) => isCited(relativePath))
    .map(({ distance, ...source }, index) => ({
      id: index + 1,
      ...source,
      score: distance,
    }));
};
