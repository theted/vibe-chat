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
    ".envrc",
    "config/.env-secrets",
  ])("refuses %p", (input) => {
    expect(() => toRepoRelativePath(input)).toThrow(RepoPathError);
  });

  test("allows paths that only mention env without being .env files", () => {
    expect(toRepoRelativePath("docs/env.md")).toBe("docs/env.md");
    expect(toRepoRelativePath("src/environment.ts")).toBe("src/environment.ts");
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
