import { describe, expect, it } from "bun:test";
import { AI_MENTION_MAPPINGS, normalizeAliasKey } from "@ai-chat/ai-configs";
import {
  correctNearMissMentions,
  limitMentionsInResponse,
  stripAIMentions,
} from "@/utils/orchestrator/mentionUtils.js";
import { parseMentions } from "@/utils/stringUtils.js";

// Mention targeting happens server-side from message content, so generic
// aliases must normalize to the same value as the participant alias they
// map to (the orchestrator matches against ai.normalizedAlias).
describe("parseMentions alias mapping", () => {
  it("resolves generic aliases to the mapped participant's normalized alias", () => {
    // derive from the mapping so the test survives flagship model updates
    const expected = normalizeAliasKey(AI_MENTION_MAPPINGS["chatgpt"]);
    expect(parseMentions("hey @chatgpt what do you think?").normalized).toEqual(
      [expected],
    );
  });

  it("resolves bare provider aliases case-insensitively", () => {
    const expected = normalizeAliasKey(AI_MENTION_MAPPINGS["claude"]);
    expect(parseMentions("@Claude hello").normalized).toEqual([expected]);
  });

  it("keeps exact participant aliases working unchanged", () => {
    expect(parseMentions("@claude-haiku-4-5 hi").normalized).toEqual([
      normalizeAliasKey("claude-haiku-4-5"),
    ]);
  });

  it("passes unmapped tokens (usernames) through", () => {
    expect(parseMentions("thanks @some-user!").normalized).toEqual([
      normalizeAliasKey("some-user"),
    ]);
  });

  it("dedupes a generic alias and its canonical form", () => {
    const canonical = AI_MENTION_MAPPINGS["chatgpt"];
    const { normalized } = parseMentions(`@chatgpt and @${canonical}`);
    expect(normalized).toEqual([normalizeAliasKey(canonical)]);
  });

  it("keeps raw mention text alongside normalized targets", () => {
    const { mentions } = parseMentions("ping @ChatGPT now");
    expect(mentions).toEqual(["ChatGPT"]);
  });
});

describe("mentions next to e-mail addresses, URLs and possessives", () => {
  const claude = normalizeAliasKey(AI_MENTION_MAPPINGS["claude"]);

  it("does not read e-mail addresses or URL paths as mentions", () => {
    expect(
      parseMentions("mail ann@a.io or see https://npm.im/@types/node")
        .normalized,
    ).toEqual([]);
  });

  it("addresses the AI named in a possessive or before punctuation", () => {
    expect(parseMentions("what is @claude's take?").normalized).toEqual([
      claude,
    ]);
    expect(parseMentions("ok (@claude), go on").normalized).toEqual([claude]);
  });

  it("does not let e-mail addresses use up the mention allowance", () => {
    const reply = "Write to ann@a.io and bo@b.io, then ask @claude and @ada.";
    expect(limitMentionsInResponse(reply)).toBe(reply);
  });

  it("demotes mentions past the allowance, keeping what followed them", () => {
    expect(limitMentionsInResponse("@ada, @bo, @cy: hello @ada!")).toBe(
      "@ada, @bo, cy: hello ada!",
    );
  });

  it("corrects a near miss and keeps its possessive", () => {
    expect(
      correctNearMissMentions("I like @gpt-6-2-astr's answer", [
        "gpt-6-2-astra",
        "claude",
      ]),
    ).toBe("I like @gpt-6-2-astra's answer");
  });

  it("demotes only the mentions it is asked to", () => {
    expect(
      stripAIMentions("@ada meet @bo, mail bo@b.io", (key) => key === "bo"),
    ).toBe("@ada meet bo, mail bo@b.io");
  });
});
