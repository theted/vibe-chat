import { describe, expect, test } from "bun:test";

import { chunkContent } from "./chunkContent";

const lines = (count: number) =>
  Array.from({ length: count }, (_, line) => `line ${line + 1}`).join("\n");

describe("chunkContent", () => {
  // endLine is the line after a chunk that ends on a line break. It's stored
  // in the live index, so correcting it needs an INDEX_FORMAT_VERSION bump.
  test("ends chunks on a line break and overlaps them", () => {
    const chunks = chunkContent(lines(9), { chunkSize: 24, chunkOverlap: 7 });
    expect(chunks).toEqual([
      { content: "line 1\nline 2\nline 3\nline 4", startLine: 1, endLine: 5 },
      { content: "line 4\nline 5\nline 6\nline 7", startLine: 4, endLine: 8 },
      { content: "line 7\nline 8\nline 9", startLine: 7, endLine: 9 },
    ]);
  });

  test("cuts mid-line when the next line break is too far away", () => {
    const chunks = chunkContent("x".repeat(25), {
      chunkSize: 10,
      chunkOverlap: 0,
    });
    expect(chunks.map(({ content }) => content.length)).toEqual([10, 10, 5]);
  });

  test("skips blank chunks", () => {
    expect(
      chunkContent("\n".repeat(50), { chunkSize: 10, chunkOverlap: 2 }),
    ).toEqual([]);
  });

  // An overlap that isn't smaller than the chunk would never advance
  test.each([
    [200, 300],
    [200, 200],
    [0, 0],
    [200, -1],
    [Number.NaN, 10],
  ])("rejects chunk size %p with overlap %p", (chunkSize, chunkOverlap) => {
    expect(() => chunkContent("content", { chunkSize, chunkOverlap })).toThrow(
      "Invalid chunking",
    );
  });
});
