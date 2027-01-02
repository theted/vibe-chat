import { describe, expect, it } from "bun:test";
import { parseGitLog, plainSubject } from "./commits.js";

const record = (sha: string, subject: string, body = "") =>
  `${sha}\x1f${subject}\x1f${body}\x1e`;

describe("parseGitLog", () => {
  it("reads each commit with the category of its prefix", () => {
    const log = [
      record("a1", "feat: add rooms"),
      record("b2", "fix(server)!: keep: colons"),
      record("c3", "Refresh the screenshot"),
      record("d4", "server: tidy up"),
      record("e5", "constructor: not a type"),
    ].join("\n");

    expect(
      parseGitLog(log).map(({ sha, category }) => [sha, category]),
    ).toEqual([
      ["a1", "features"],
      ["b2", "fixes"],
      ["c3", null],
      ["d4", null],
      ["e5", null],
    ]);
  });

  it("keeps the body but not its trailers", () => {
    const [commit] = parseGitLog(
      record("a1", "fix: x", "Why it broke.\n\nCo-Authored-By: A <a@b.c>\n"),
    );
    expect(commit.body).toBe("Why it broke.");
  });

  it("returns nothing for an empty log", () => {
    expect(parseGitLog("")).toEqual([]);
  });
});

describe("plainSubject", () => {
  it("drops a known prefix and keeps any other", () => {
    const [known, unknown] = parseGitLog(
      record("a1", "fix(client): keep focus") + record("b2", "server: tidy up"),
    );
    expect(plainSubject(known)).toBe("Keep focus");
    expect(plainSubject(unknown)).toBe("Server: tidy up");
  });
});
