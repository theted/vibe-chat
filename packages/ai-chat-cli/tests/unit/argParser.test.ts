import { describe, expect, it, spyOn } from "bun:test";
import { DEFAULT_MAX_TURNS, MAX_TURNS_LIMIT } from "@/config/constants.js";
import { parseArgs, parseTurnCount } from "@/utils/argParser.js";
import type { ParsedArgs } from "@/types/cli.js";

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
      expect(parseArgs(["--maxTurns", value])).toMatchObject({
        maxTurns: DEFAULT_MAX_TURNS,
      });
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

  it.each<[string, string[], Partial<ParsedArgs>]>([
    [
      "two providers and a topic",
      ["openai", "anthropic", "Discuss the future of AI"],
      {
        command: "start",
        participants: [
          { provider: "openai", model: null },
          { provider: "anthropic", model: null },
        ],
        topic: "Discuss the future of AI",
        maxTurns: DEFAULT_MAX_TURNS,
        singlePromptMode: false,
      },
    ],
    [
      "providers with models",
      ["mistral:MISTRAL_SMALL", "grok:grok_4_7", "openai:GPT6_LUNA", "Love"],
      {
        participants: [
          { provider: "mistral", model: "MISTRAL_SMALL" },
          { provider: "grok", model: "GROK_4_7" },
          { provider: "openai", model: "GPT6_LUNA" },
        ],
        topic: "Love",
        singlePromptMode: true,
      },
    ],
    [
      "a turn count",
      ["grok", "gemini", "Nature of consciousness?", "8"],
      {
        topic: "Nature of consciousness?",
        maxTurns: 8,
        singlePromptMode: false,
      },
    ],
    [
      "one provider",
      ["gemini", "Hello"],
      {
        participants: [{ provider: "gemini", model: null }],
        singlePromptMode: true,
      },
    ],
    [
      "a bare model name",
      ["gpt4o", "anthropic", "Hello"],
      {
        participants: [
          { provider: "openai", model: "GPT4O" },
          { provider: "anthropic", model: null },
        ],
      },
    ],
    [
      "provider aliases",
      ["gemeni", "google", "Moonshot", "z", "z.ai:GLM", "Hello"],
      {
        participants: [
          { provider: "gemini", model: null },
          { provider: "gemini", model: null },
          { provider: "kimi", model: null },
          { provider: "zai", model: null },
          { provider: "zai", model: "GLM" },
        ],
      },
    ],
    [
      "a topic only",
      ["Tabs or spaces?"],
      {
        participants: [
          { provider: "openai", model: null },
          { provider: "anthropic", model: null },
        ],
        topic: "Tabs or spaces?",
        singlePromptMode: false,
      },
    ],
    [
      "providers only",
      ["openai", "anthropic"],
      { topic: "Discuss this topic in an interesting way." },
    ],
    [
      "a lone number as the topic",
      ["openai", "anthropic", "42"],
      { topic: "42", maxTurns: DEFAULT_MAX_TURNS },
    ],
    [
      "flags",
      [
        "--participant",
        "openai:GPT4O",
        "--participant",
        "google",
        "--topic",
        "Tabs or spaces?",
        "--maxTurns",
        "4",
        "--singlePromptMode",
      ],
      {
        command: "start",
        participants: [
          { provider: "openai", model: "GPT4O" },
          { provider: "gemini", model: null },
        ],
        topic: "Tabs or spaces?",
        maxTurns: 4,
        singlePromptMode: true,
      },
    ],
    [
      "flags without participants",
      ["--topic", "Hello"],
      {
        participants: [
          { provider: "openai", model: null },
          { provider: "anthropic", model: null },
        ],
        singlePromptMode: false,
      },
    ],
    [
      "continue with everything left out",
      ["continue", "chat.json"],
      {
        command: "continue",
        conversationFile: "chat.json",
        participants: [],
        additionalTurns: DEFAULT_MAX_TURNS,
      },
    ],
    [
      "continue with other participants",
      ["Continue", "chat.json", "openai:GPT4O", "google"],
      {
        command: "continue",
        participants: [
          { provider: "openai", model: "GPT4O" },
          { provider: "gemini", model: null },
        ],
      },
    ],
  ])("parses %s", (_form, args, expected) => {
    expect(parseArgs(args)).toMatchObject(expected);
  });

  it.each([
    [["openai", "anthropic", "Discuss: tabs or spaces?"]],
    [["openai", "anthropic", "Discuss:", "tabs", "or", "spaces?"]],
  ])("keeps a colon in the topic of %p", (args) => {
    expect(parseArgs(args)).toMatchObject({
      participants: [
        { provider: "openai", model: null },
        { provider: "anthropic", model: null },
      ],
      topic: "Discuss: tabs or spaces?",
    });
  });

  it("takes a link for a topic", () => {
    expect(parseArgs(["openai", "https://example.com/"])).toMatchObject({
      topic: "https://example.com/",
    });
  });

  it("still takes an unknown provider:MODEL for a participant", () => {
    expect(parseArgs(["opnai:GPT4O", "anthropic", "Hello"])).toMatchObject({
      participants: [
        { provider: "opnai", model: "GPT4O" },
        { provider: "anthropic", model: null },
      ],
    });
  });

  it.each([
    [["--topic", "--maxTurns", "4"], "--topic needs a value."],
    [["--participant"], "--participant needs a value."],
    [["--topic", "tabs", "or", "spaces"], 'Unexpected argument "or".'],
    [["--turns", "4"], 'Unexpected argument "--turns".'],
  ])("refuses %p", (args, message) => {
    const logError = spyOn(console, "error").mockImplementation(
      () => undefined,
    );
    expect(parseArgs(args)).toBeNull();
    expect(logError).toHaveBeenCalledWith(
      `${message} Run with --help for usage.`,
    );
    logError.mockRestore();
  });

  it.each([
    [[]],
    [["--help"]],
    [["-h"]],
    [["openai", "--help"]],
    [["continue", "--help"]],
  ])("prints usage for %p", (args: string[]) => {
    const log = spyOn(console, "log").mockImplementation(() => undefined);
    expect(parseArgs(args)).toBeNull();
    const printed = log.mock.calls.flat().join("\n");
    log.mockRestore();
    expect(printed).toContain("Command formats:");
    expect(printed).toContain("Supported providers and models:");
    expect(printed).toContain("OPENAI_API_KEY (for OpenAI)");
  });
});
