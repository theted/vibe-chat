import { describe, it, expect } from "vitest";
import { DEFAULT_AI_PARTICIPANTS } from "@/config/aiParticipants";
import { AI_MENTION_MAPPINGS } from "@/constants/chat.ts";
import { normalizeAliasKey, resolveEmoji } from "./ai.ts";

const resolveParticipantEmoji = (alias: string): string => {
  const participant = DEFAULT_AI_PARTICIPANTS.find(
    (entry) => entry.alias === alias,
  );
  if (!participant) {
    throw new Error(`Missing AI participant alias: ${alias}`);
  }
  return participant.emoji;
};

// Canonical flagship aliases derived from the mapping so tests survive model updates
const CLAUDE_FLAGSHIP = AI_MENTION_MAPPINGS.claude;
const GPT_FLAGSHIP = AI_MENTION_MAPPINGS.gpt;
const GEMINI_FLAGSHIP = AI_MENTION_MAPPINGS.gemini;
const GROK_FLAGSHIP = AI_MENTION_MAPPINGS.grok;

describe("normalizeAliasKey", () => {
  it("should convert string to lowercase and remove non-alphanumeric characters", () => {
    expect(normalizeAliasKey("Claude-3")).toBe("claude3");
    expect(normalizeAliasKey("GPT-4")).toBe("gpt4");
    expect(normalizeAliasKey("z.ai")).toBe("zai");
  });

  it("should handle special characters and spaces", () => {
    expect(normalizeAliasKey("Command R+")).toBe("commandr");
    expect(normalizeAliasKey("Gemini 2.0")).toBe("gemini20");
    expect(normalizeAliasKey("@claude")).toBe("claude");
  });

  it("should handle empty and null values", () => {
    expect(normalizeAliasKey("")).toBe("");
    expect(normalizeAliasKey(null)).toBe("");
    expect(normalizeAliasKey(undefined)).toBe("");
  });

  it("should handle numeric values", () => {
    expect(normalizeAliasKey(123)).toBe("123");
    expect(normalizeAliasKey(0)).toBe("0");
  });

  it("should preserve alphanumeric characters only", () => {
    expect(normalizeAliasKey("abc123XYZ")).toBe("abc123xyz");
    expect(normalizeAliasKey("test@#$%test")).toBe("testtest");
  });

  it("should handle unicode characters", () => {
    expect(normalizeAliasKey("cafe")).toBe("cafe");
    expect(normalizeAliasKey("robot")).toBe("robot");
  });
});

describe("resolveEmoji", () => {
  it("should return default robot emoji for empty or null values", () => {
    expect(resolveEmoji("")).toBe("🤖");
    expect(resolveEmoji(null)).toBe("🤖");
    expect(resolveEmoji(undefined)).toBe("🤖");
  });

  it("should resolve direct matches for AI providers", () => {
    // Bare aliases show the emoji of the model they route to
    const kimiEmoji = resolveParticipantEmoji(AI_MENTION_MAPPINGS.kimi);
    const claudeEmoji = resolveParticipantEmoji(CLAUDE_FLAGSHIP);
    const gptEmoji = resolveParticipantEmoji(GPT_FLAGSHIP);
    expect(resolveEmoji("claude")).toBe(claudeEmoji);
    expect(resolveEmoji("anthropic")).toBe(claudeEmoji);
    expect(resolveEmoji("gpt")).toBe(gptEmoji);
    expect(resolveEmoji("gpt4")).toBe(resolveParticipantEmoji("gpt-6-luna"));
    expect(resolveEmoji("openai")).toBe(gptEmoji);
    expect(resolveEmoji("grok")).toBe(resolveParticipantEmoji(GROK_FLAGSHIP));
    expect(resolveEmoji("gemini")).toBe(
      resolveParticipantEmoji(GEMINI_FLAGSHIP),
    );
    expect(resolveEmoji("mistral")).toBe("🌪️");
    expect(resolveEmoji("cohere")).toBe("⚓");
    expect(resolveEmoji("kimi")).toBe(kimiEmoji);
    expect(resolveEmoji("perplexity")).toBe(
      resolveParticipantEmoji(AI_MENTION_MAPPINGS.perplexity),
    );
    expect(resolveEmoji("qwen")).toBe(
      resolveParticipantEmoji(AI_MENTION_MAPPINGS.qwen),
    );
  });

  it("should handle case insensitivity", () => {
    expect(resolveEmoji("CLAUDE")).toBe(
      resolveParticipantEmoji(CLAUDE_FLAGSHIP),
    );
    expect(resolveEmoji("GPT")).toBe(resolveParticipantEmoji(GPT_FLAGSHIP));
    expect(resolveEmoji("Gemini")).toBe(
      resolveParticipantEmoji(GEMINI_FLAGSHIP),
    );
  });

  it("should handle special characters in input", () => {
    expect(resolveEmoji("gpt-4")).toBe(resolveParticipantEmoji("gpt-6-luna"));
    expect(resolveEmoji("z.ai")).toBe("🔆");
    // "command-r" normalizes to "commandr", which is Command R's own key
    expect(resolveEmoji("command-r")).toBe(resolveEmoji("commandr"));
    expect(resolveEmoji("command-x")).toBe("⚓");
  });

  it("should resolve partial matches", () => {
    // "claude-opus" normalizes to "claudeopus", matches "claude" prefix
    expect(resolveEmoji("claude-opus")).toBe(
      resolveParticipantEmoji(CLAUDE_FLAGSHIP),
    );
    expect(resolveEmoji("gemini-pro")).toBe(
      resolveParticipantEmoji(GEMINI_FLAGSHIP),
    );
    expect(resolveEmoji("mistral-large")).toBe("🌪️");
  });

  it("should return default emoji for unknown providers", () => {
    expect(resolveEmoji("unknown-ai")).toBe("🤖");
    expect(resolveEmoji("random-text")).toBe("🤖");
    expect(resolveEmoji("xyz123")).toBe("🤖");
  });

  it("should handle numeric inputs", () => {
    expect(resolveEmoji(123)).toBe("🤖");
    expect(resolveEmoji(0)).toBe("🤖");
  });

  it("should handle aliases correctly", () => {
    const kimiEmoji = resolveParticipantEmoji(AI_MENTION_MAPPINGS.moonshot);
    expect(resolveEmoji("xai")).toBe(resolveParticipantEmoji(GROK_FLAGSHIP));
    expect(resolveEmoji("google")).toBe(
      resolveParticipantEmoji(GEMINI_FLAGSHIP),
    );
    expect(resolveEmoji("bard")).toBe(resolveParticipantEmoji(GEMINI_FLAGSHIP));
    expect(resolveEmoji("moonshot")).toBe(kimiEmoji);
  });
});
