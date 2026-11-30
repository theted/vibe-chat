import { describe, expect, test } from "bun:test";

import { RepoPathError, resolveInRepo, toRepoRelativePath } from "./repoPaths";

describe("toRepoRelativePath", () => {
  test.each([
    ["packages/server/src/app.ts", "packages/server/src/app.ts"],
    ["./packages/server/", "packages/server"],
    ["/README.md", "README.md"],
    ["packages/../README.md", "README.md"],
    ["", ""],
    [".", ""],
    [undefined, ""],
  ])("%p -> %p", (input, expected) => {
    expect(toRepoRelativePath(input)).toBe(expected);
  });

  test.each([
    "../etc/passwd",
    "packages/../../x",
    ".git/config",
    ".env",
    "packages/server/.env.local",
  ])("refuses %p", (input) => {
    expect(() => toRepoRelativePath(input)).toThrow(RepoPathError);
  });

  test("allows .env.example lookalikes only when they aren't .env files", () => {
    expect(toRepoRelativePath(".envrc-notes.md")).toBe(".envrc-notes.md");
  });
});

describe("resolveInRepo", () => {
  test("stays inside the root", () => {
    expect(resolveInRepo("/repo", "a/b.ts")).toBe("/repo/a/b.ts");
    expect(() => resolveInRepo("/repo", "../x")).toThrow(RepoPathError);
    expect(() => resolveInRepo("/repo", "../repo-other/x")).toThrow(
      RepoPathError,
    );
  });
});
