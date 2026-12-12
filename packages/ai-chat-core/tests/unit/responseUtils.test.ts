import { describe, expect, it } from "bun:test";
import { CONTEXT_LIMITS } from "@/orchestrator/constants.js";
import {
  excerptForQuote,
  truncateResponse,
} from "@/utils/orchestrator/responseUtils.js";

const sentences = (count: number, separator = " ") =>
  Array.from({ length: count }, (_, i) => `Sentence ${i + 1}.`).join(separator);

describe("truncateResponse", () => {
  it("returns a reply within the limit as written", () => {
    const reply = `Here you go:\n\n- one\n- two\n\n\`\`\`js\nconst a = 1;\n\`\`\``;
    expect(truncateResponse(reply)).toBe(reply);
    expect(truncateResponse({ content: `  ${reply}  ` })).toBe(reply);
  });

  it("cuts after the last sentence it keeps", () => {
    const reply = sentences(CONTEXT_LIMITS.MAX_SENTENCES + 5);
    expect(truncateResponse(reply)).toBe(
      sentences(CONTEXT_LIMITS.MAX_SENTENCES),
    );
  });

  it("keeps the formatting of what it keeps", () => {
    // One sentence per line, as a list: joined with spaces this used to
    // collapse into a single line
    const lines = Array.from(
      { length: CONTEXT_LIMITS.MAX_SENTENCES + 3 },
      (_, i) => `- Point ${i + 1}.`,
    );
    const truncated = truncateResponse(lines.join("\n"));

    expect(truncated.split("\n")).toEqual(
      lines.slice(0, CONTEXT_LIMITS.MAX_SENTENCES),
    );
  });

  it("does not glue a code fence to the text before it", () => {
    const reply = `Intro.\n\n\`\`\`js\nconst a = 1;\n\`\`\`\n\n${sentences(
      CONTEXT_LIMITS.MAX_SENTENCES + 2,
    )}`;

    expect(truncateResponse(reply)).toStartWith(
      "Intro.\n\n```js\nconst a = 1;\n```\n\n",
    );
  });

  it.each([null, undefined, "", { content: null }, 7])(
    "returns an empty string for %p",
    (response) => {
      expect(truncateResponse(response as never)).toBe("");
    },
  );
});

describe("excerptForQuote", () => {
  it("shortens long text with an ellipsis inside the limit", () => {
    const excerpt = excerptForQuote("word ".repeat(100), 20);
    expect(excerpt.length).toBeLessThanOrEqual(20);
    expect(excerpt.endsWith("…")).toBe(true);
  });
});
