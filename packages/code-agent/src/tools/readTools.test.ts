import { afterAll, describe, expect, test } from "bun:test";

import { RepoPathError } from "../repoPaths";
import { createTestRepo } from "../testRepo";
import { Workspace } from "../workspace";
import { gitLog } from "./gitLog";
import { grepCode } from "./grepCode";
import { listFiles } from "./listFiles";
import { readFile } from "./readFile";
import { ReadToolError } from "./shared";

const repo = createTestRepo();
const workspace = new Workspace({ dir: repo.dir });
afterAll(repo.cleanup);

describe("readFile", () => {
  test("returns numbered lines with a header", async () => {
    const text = await readFile(workspace, {
      path: "packages/server/src/app.ts",
      startLine: 2,
      endLine: 3,
    });
    expect(text).toBe(
      "packages/server/src/app.ts (lines 2-3 of 30)\n    2\tconst line2 = 2;\n    3\tconst line3 = 3;",
    );
  });

  test("doesn't count a terminal newline as a line", async () => {
    expect(await readFile(workspace, { path: "README.md" })).toBe(
      "README.md (lines 1-1 of 1)\n    1\t# Demo",
    );
  });

  test("refuses a symlink to a blocked file", async () => {
    await expect(readFile(workspace, { path: "env-link" })).rejects.toThrow(
      RepoPathError,
    );
  });

  test("refuses a reversed line range", async () => {
    await expect(
      readFile(workspace, {
        path: "packages/server/src/app.ts",
        startLine: 3,
        endLine: 2,
      }),
    ).rejects.toThrow(ReadToolError);
  });

  test("explains missing files and directories", async () => {
    await expect(readFile(workspace, { path: "nope.ts" })).rejects.toThrow(
      ReadToolError,
    );
    await expect(readFile(workspace, { path: "packages" })).rejects.toThrow(
      /directory/,
    );
  });

  test("refuses .env and paths outside the repo", async () => {
    await expect(readFile(workspace, { path: ".env" })).rejects.toThrow(
      RepoPathError,
    );
    await expect(readFile(workspace, { path: "../x" })).rejects.toThrow(
      RepoPathError,
    );
  });
});

describe("listFiles", () => {
  test("lists a directory's entries, folders first", async () => {
    expect(await listFiles(workspace, { dir: "packages/server" })).toBe(
      "packages/server/ (1 entries)\nsrc/",
    );
    const root = await listFiles(workspace, {});
    expect(root).toContain(".github/");
    expect(root).toContain("README.md");
    expect(root).not.toContain(".env\n");
  });

  test("matches a glob under a directory", async () => {
    const text = await listFiles(workspace, {
      dir: "packages",
      glob: "**/*.ts",
    });
    expect(text).toBe(
      "2 files:\npackages/server/src/app.ts\npackages/server/src/config.ts",
    );
  });
});

describe("grepCode", () => {
  test("finds matches with path and line", async () => {
    expect(await grepCode(workspace, { pattern: "CHAT_COOLDOWN_MS" })).toBe(
      "packages/server/src/config.ts:1:export const CHAT_COOLDOWN_MS = 120_000;",
    );
  });

  test("keeps the path when searching a single file", async () => {
    expect(
      await grepCode(workspace, {
        pattern: "CHAT_COOLDOWN_MS",
        path: "packages/server/src/config.ts",
      }),
    ).toBe(
      "packages/server/src/config.ts:1:export const CHAT_COOLDOWN_MS = 120_000;",
    );
  });

  test("searches hidden folders but never .env", async () => {
    expect(await grepCode(workspace, { pattern: "name: CI" })).toContain(
      ".github/workflows/ci.yml",
    );
    expect(await grepCode(workspace, { pattern: "SECRET" })).toBe(
      "No matches for /SECRET/.",
    );
  });

  test("refuses a symlink to a blocked file", async () => {
    await expect(
      grepCode(workspace, { pattern: ".", path: "env-link" }),
    ).rejects.toThrow(RepoPathError);
  });

  test("reports a bad regex as a tool error", async () => {
    await expect(grepCode(workspace, { pattern: "(" })).rejects.toThrow(
      ReadToolError,
    );
  });
});

describe("gitLog", () => {
  test("lists commits", async () => {
    expect(await gitLog(workspace, {})).toMatch(
      /^[0-9a-f]+ \d{4}-\d{2}-\d{2} Test: Initial commit$/,
    );
  });
});
