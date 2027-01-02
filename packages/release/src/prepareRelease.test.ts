import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { parseGitLog } from "./commits.js";
import { prepareRelease } from "./prepareRelease.js";
import type { SummaryEntry } from "./summary.js";

const REPO_URL = "https://github.com/o/r";

const commitsOf = (...subjects: string[]) =>
  parseGitLog(
    subjects
      .map(
        (subject, index) =>
          `${index + 1}${"0".repeat(39)}\x1f${subject}\x1f\x1e`,
      )
      .join(""),
  );

const release = (
  subjects: string[],
  summarize: (() => Promise<SummaryEntry[]>) | null,
) =>
  prepareRelease({
    commits: commitsOf(...subjects),
    previousVersion: "v1.0.0",
    mode: "auto",
    repoUrl: REPO_URL,
    summarize,
  });

/** The notes without the links, which one test checks on their own. */
const outline = (notes: string | null) =>
  notes
    ?.replace(/\]\([^)]*\)/g, "]")
    .split("\n")
    .filter((line) => /^\s*- /.test(line));

describe("prepareRelease", () => {
  let warn: ReturnType<typeof spyOn>;
  beforeEach(() => {
    warn = spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    warn.mockRestore();
  });

  it("groups Claude's entries by category, in a fixed order", async () => {
    const { version, notes } = await release(
      ["ci: cache", "fix: a", "fix: b", "Add rooms"],
      async () => [
        { category: "ci", text: "Cache installs", commits: [1] },
        { category: "fixes", text: "Fix a and b", commits: [2, 3] },
        { category: "features", text: "Add rooms", commits: [4] },
      ],
    );

    expect(version).toBe("v1.1.0");
    expect(outline(notes)).toEqual([
      "- ✨ **Features**",
      "  - Add rooms ([4000000])",
      "- 🐛 **Fixes**",
      "  - Fix a and b ([2000000], [3000000])",
      "- 👷 **CI**",
      "  - Cache installs ([1000000])",
    ]);
  });

  it("links commits and the full comparison", async () => {
    const { notes } = await release(["fix: a"], null);
    expect(notes).toContain(`[1000000](${REPO_URL}/commit/1${"0".repeat(39)})`);
    expect(notes).toContain(`${REPO_URL}/compare/v1.0.0...v1.0.1`);
  });

  it("adds commits Claude left out and ignores made-up or repeated ones", async () => {
    const { notes } = await release(["fix: a", "docs: b"], async () => [
      { category: "fixes", text: "Fix a", commits: [1, 1, 0, 99] },
      { category: "fixes", text: "Fix a again", commits: [1] },
    ]);

    expect(outline(notes)).toEqual([
      "- 🐛 **Fixes**",
      "  - Fix a ([1000000])",
      "- 📝 **Docs**",
      "  - B ([2000000])",
    ]);
  });

  it("goes by the prefix when Claude picks another category", async () => {
    const { version, notes } = await release(["fix: a"], async () => [
      { category: "features", text: "Fix a", commits: [1] },
    ]);
    expect(version).toBe("v1.0.1");
    expect(outline(notes)?.[0]).toBe("- 🐛 **Fixes**");
  });

  it("counts a feature merged into another entry for the version", async () => {
    const { version } = await release(["fix: a", "feat: b"], async () => [
      { category: "fixes", text: "Fix a", commits: [1, 2] },
    ]);
    expect(version).toBe("v1.1.0");
  });

  it("lists plain subjects when Claude fails", async () => {
    const { version, notes } = await release(["feat: a", "Tidy up"], () =>
      Promise.reject(new Error("529 overloaded")),
    );

    expect(version).toBe("v1.1.0");
    expect(outline(notes)).toEqual([
      "- ✨ **Features**",
      "  - A ([1000000])",
      "- 📦 **Other changes**",
      "  - Tidy up ([2000000])",
    ]);
    expect(warn).toHaveBeenCalled();
  });

  it("doesn't ping GitHub users or lose text that looks like HTML", async () => {
    const { notes } = await release(
      ["fix: @chat greets <name>, not `<b>`"],
      null,
    );
    expect(notes).not.toContain("@chat");
    expect(notes).toContain("greets &lt;name>, not `<b>`");
  });

  it("keeps the version and writes no notes without new commits", async () => {
    const summarize = () => Promise.reject(new Error("must not be called"));
    expect(await release([], summarize)).toEqual({
      version: "v1.0.0",
      notes: null,
    });
    expect(warn).not.toHaveBeenCalled();
  });
});
