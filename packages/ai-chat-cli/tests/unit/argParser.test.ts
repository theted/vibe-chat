import { describe, expect, it, spyOn } from "bun:test";
import { DEFAULT_MAX_TURNS, MAX_TURNS_LIMIT } from "@/config/constants.js";
import { parseArgs, parseTurnCount } from "@/utils/argParser.js";

describe("parseTurnCount", () => {
  it.each([
    ["1", 1],
    ["25", 25],
    [String(MAX_TURNS_LIMIT), MAX_TURNS_LIMIT],
  ])("accepts %p", (value, expected) => {
    expect(parseTurnCount(value)).toBe(expected);
  });

  it.each([
    "0",
    "-5",
    "2.5",
    "abc",
    "",
    undefined,
    String(MAX_TURNS_LIMIT + 1),
  ])("rejects %p", (value) => {
    expect(parseTurnCount(value)).toBeNull();
  });
});

describe("parseArgs", () => {
  it("reads a trailing turn count in positional form", () => {
    const parsed = parseArgs([
      "openai",
      "anthropic",
      "tabs",
      "or",
      "spaces",
      "12",
    ]);
    expect(parsed).toMatchObject({ topic: "tabs or spaces", maxTurns: 12 });
  });

  it("keeps a year at the end of the topic as topic text", () => {
    const parsed = parseArgs([
      "openai",
      "anthropic",
      "the",
      "history",
      "of",
      "1984",
    ]);
    expect(parsed).toMatchObject({
      topic: "the history of 1984",
      maxTurns: DEFAULT_MAX_TURNS,
    });
  });

  it("falls back to the default for an out-of-range --maxTurns", () => {
    const warn = spyOn(console, "warn").mockImplementation(() => undefined);
    for (const value of ["0", "-5", "500"]) {
      expect(parseArgs(["--maxTurns", value])?.maxTurns).toBe(
        DEFAULT_MAX_TURNS,
      );
    }
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });

  it("reads the additional turns of a continued conversation", () => {
    expect(parseArgs(["continue", "chat.json", "openai", "5"])).toMatchObject({
      command: "continue",
      conversationFile: "chat.json",
      additionalTurns: 5,
    });
  });
});
