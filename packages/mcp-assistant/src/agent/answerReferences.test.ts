import { expect, test } from "bun:test";

import type { CodeSnippet } from "../codeSearch";
import { ensureIssueLinks, selectCitedSources } from "./answerReferences";

const issue = { number: 3, title: "T", url: "https://github.com/x/y/issues/3" };

test("adds the link when the answer left it out", () => {
  expect(ensureIssueLinks("Done!", [issue], [])).toBe(
    "Done!\nFiled #3: https://github.com/x/y/issues/3",
  );
  expect(ensureIssueLinks("", [issue], [])).toBe(
    "Filed #3: https://github.com/x/y/issues/3",
  );
});

test("leaves an answer that already links it alone", () => {
  const answer = `Filed it: ${issue.url}`;
  expect(ensureIssueLinks(answer, [issue], [])).toBe(answer);
});

test("adds comment links the answer left out", () => {
  const comment = {
    issueNumber: 3,
    url: "https://github.com/x/y/issues/3#issuecomment-5",
  };
  expect(ensureIssueLinks("Done!", [], [comment])).toBe(
    "Done!\nCommented on #3: https://github.com/x/y/issues/3#issuecomment-5",
  );
  expect(ensureIssueLinks(`See ${comment.url}`, [], [comment])).toBe(
    `See ${comment.url}`,
  );
});

const snippet = (relativePath: string, startLine: number): CodeSnippet => ({
  relativePath,
  startLine,
  endLine: startLine + 9,
  content: `${relativePath} from ${startLine}`,
  distance: startLine / 100,
});

test("lists each cited file once, by full path or backticked basename", () => {
  const sources = selectCitedSources(
    "See packages/a/one.ts and `two.ts`, not three.ts.",
    [
      snippet("packages/a/three.ts", 1),
      snippet("packages/a/one.ts", 10),
      snippet("packages/b/two.ts", 20),
      snippet("packages/a/one.ts", 30),
    ],
  );
  expect(
    sources.map(({ id, relativePath, startLine, score }) => [
      id,
      relativePath,
      startLine,
      score,
    ]),
  ).toEqual([
    [1, "packages/a/one.ts", 10, 0.1],
    [2, "packages/b/two.ts", 20, 0.2],
  ]);
});
