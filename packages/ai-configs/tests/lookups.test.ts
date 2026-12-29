import { describe, it, expect } from "bun:test";

import { normalizeAliasKey } from "../src/aliasUtils.js";
import {
  isKnownMentionAlias,
  normalizeMappingKey,
  resolveEmoji,
  resolveMentionTarget,
} from "../src/lookups.js";
import { AI_MENTION_MAPPINGS } from "../src/mentionMappings.js";
import { DEFAULT_AI_PARTICIPANTS } from "../src/participants.js";

const getParticipantByAlias = (alias: string) =>
  DEFAULT_AI_PARTICIPANTS.find(
    (p) => p.alias.toLowerCase() === alias.toLowerCase(),
  );

describe("lookups", () => {
  it("normalizes aliases with lowercase, trim, and hyphens", () => {
    expect(normalizeMappingKey("  GPT 4o ")).toBe("gpt-4o");
  });

  it("resolves emojis for known aliases and partial matches", () => {
    expect(resolveEmoji("gpt-5.2")).toBe("🌀");
    expect(resolveEmoji("grok-4.20")).toBe("🎳");
    // Parked GPT-4o shows the emoji of the model its alias now routes to
    expect(resolveEmoji("gpt-4o")).toBe("🌖");
  });
});

describe("resolveEmoji follows routing", () => {
  // Bare aliases (kimi, qwen, perplexity) used to show one model's emoji and
  // route to another (fixed 2026-12-03)
  it("shows the emoji of the model a mention alias routes to", () => {
    const mismatches = Object.keys(AI_MENTION_MAPPINGS).flatMap((alias) => {
      const target = getParticipantByAlias(resolveMentionTarget(alias));
      return target && resolveEmoji(alias) !== target.emoji
        ? [`${alias}: ${resolveEmoji(alias)} but routes to ${target.emoji}`]
        : [];
    });

    expect(mismatches).toEqual([]);
  });
});

describe("resolveMentionTarget", () => {
  it("resolves generic aliases to canonical participant aliases", () => {
    // derive from the mapping so the test survives flagship model updates
    expect(resolveMentionTarget("claude")).toBe(AI_MENTION_MAPPINGS["claude"]);
    expect(resolveMentionTarget("chatgpt")).toBe(
      AI_MENTION_MAPPINGS["chatgpt"],
    );
    expect(resolveMentionTarget("grok")).toBe(AI_MENTION_MAPPINGS["grok"]);
  });

  it("is case-insensitive and tolerates stray punctuation", () => {
    expect(resolveMentionTarget("ChatGPT")).toBe(
      AI_MENTION_MAPPINGS["chatgpt"],
    );
    expect(resolveMentionTarget("chatgpt,")).toBe(
      AI_MENTION_MAPPINGS["chatgpt"],
    );
    expect(resolveMentionTarget("GPT-4!")).toBe(AI_MENTION_MAPPINGS["gpt-4"]);
  });

  it("passes unmapped tokens through unchanged (usernames, exact aliases)", () => {
    expect(resolveMentionTarget("some-user")).toBe("some-user");
    expect(resolveMentionTarget("claude-haiku-4-5")).toBe("claude-haiku-4-5");
  });

  it("resolves flagship aliases to real active participants", () => {
    // The bare provider aliases must always land on a participant that exists
    for (const alias of [
      "claude",
      "haiku",
      "sonnet",
      "opus",
      "gpt",
      "gemini",
      "grok",
      "openai",
      "chatgpt",
    ]) {
      const canonical = resolveMentionTarget(alias);
      const participant = getParticipantByAlias(canonical);
      expect(participant?.status).toBe("active");
    }
  });

  it("ignores keys that only exist on Object.prototype", () => {
    for (const token of ["constructor", "toString", "__proto__", "valueOf"]) {
      expect(resolveMentionTarget(token)).toBe(token);
      expect(isKnownMentionAlias(token)).toBe(false);
      expect(resolveEmoji(token)).toBe("🤖");
    }
  });

  it("sends a mention to the same model with or without punctuation", () => {
    expect(resolveMentionTarget("command-r")).toBe("command-r");
    expect(resolveMentionTarget("command-r,")).toBe("command-r");
    expect(resolveMentionTarget("Command-R!")).toBe("command-r");
  });
});

describe("AI_MENTION_MAPPINGS integrity", () => {
  const entries = Object.entries(AI_MENTION_MAPPINGS);
  const participantAliases = new Set(
    DEFAULT_AI_PARTICIPANTS.map(({ alias }) => normalizeAliasKey(alias)),
  );

  it("has no two spellings of one key pointing at different models", () => {
    const targetsByStrictKey = new Map<string, Set<string>>();
    for (const [key, target] of entries) {
      const strictKey = normalizeAliasKey(key);
      targetsByStrictKey.set(
        strictKey,
        (targetsByStrictKey.get(strictKey) ?? new Set()).add(target),
      );
    }

    const collisions = [...targetsByStrictKey]
      .filter(([, targets]) => targets.size > 1)
      .map(
        ([strictKey, targets]) => `${strictKey}: ${[...targets].join(" / ")}`,
      );
    expect(collisions).toEqual([]);
  });

  it("only points at aliases some participant has", () => {
    const dangling = entries
      .filter(
        ([, target]) => !participantAliases.has(normalizeAliasKey(target)),
      )
      .map(([key, target]) => `${key} -> ${target}`);
    expect(dangling).toEqual([]);
  });

  it("has no key a mention token could never spell", () => {
    // Tokens hold no spaces and are lowercased before the exact lookup
    const unreachable = entries
      .map(([key]) => key)
      .filter((key) => normalizeMappingKey(key) !== key);
    expect(unreachable).toEqual([]);
  });
});
