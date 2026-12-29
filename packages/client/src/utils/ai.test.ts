import { describe, it, expect } from "vitest";
import { AI_EMOJI_LOOKUP } from "@ai-chat/ai-configs";
import { normalizeAliasKey, resolveEmoji } from "./ai.ts";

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
});

describe("resolveEmoji", () => {
  it("should return default robot emoji for empty or null values", () => {
    expect(resolveEmoji("")).toBe("🤖");
    expect(resolveEmoji(null)).toBe("🤖");
    expect(resolveEmoji(undefined)).toBe("🤖");
  });

  it("should handle case insensitivity", () => {
    expect(resolveEmoji("CLAUDE")).toBe(AI_EMOJI_LOOKUP.claude);
    expect(resolveEmoji("GPT")).toBe(AI_EMOJI_LOOKUP.gpt);
    expect(resolveEmoji("Gemini")).toBe(AI_EMOJI_LOOKUP.gemini);
  });

  it("should handle special characters in input", () => {
    expect(resolveEmoji("gpt-4")).toBe(AI_EMOJI_LOOKUP.gpt4);
    expect(resolveEmoji("z.ai")).toBe("🔆");
    // "command-r" normalizes to "commandr", which is Command R's own key
    expect(resolveEmoji("command-r")).toBe(resolveEmoji("commandr"));
    expect(resolveEmoji("command-x")).toBe("⚓");
  });

  it("should resolve partial matches", () => {
    // "claude-opus" normalizes to "claudeopus", matches "claude" prefix
    expect(resolveEmoji("claude-opus")).toBe(AI_EMOJI_LOOKUP.claude);
    expect(resolveEmoji("gemini-pro")).toBe(AI_EMOJI_LOOKUP.gemini);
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
});
