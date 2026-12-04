import { describe, expect, it } from "bun:test";

import { findMentionTokens, replaceMentions } from "../src/mentionTokens.js";

const handlesIn = (text: string) =>
  findMentionTokens(text).map(({ handle }) => handle);

describe("findMentionTokens", () => {
  it("finds mentions anywhere in a message", () => {
    expect(handlesIn("@claude and (@gpt-6) or\n@Ada")).toEqual([
      "claude",
      "gpt-6",
      "Ada",
    ]);
  });

  it.each([
    ["an e-mail address", "write to bob@example.com please"],
    ["two e-mail addresses", "cc ann@a.io, bo@b.io"],
    ["a scoped package in a URL", "see https://npm.im/@types/node"],
    ["text with no @ at all", "nothing to see"],
    ["a lone @", "meet @ noon"],
  ])("ignores %s", (_label, text) => {
    expect(handlesIn(text)).toEqual([]);
  });

  it("still finds the real mention after e-mail addresses", () => {
    expect(handlesIn("ann@a.io and bo@b.io say hi, @claude")).toEqual([
      "claude",
    ]);
  });

  it.each([
    ["@claude,", "claude", ","],
    ["@claude's", "claude", "'s"],
    ["@claude’s!", "claude", "’s!"],
    ["@gpt-6.2-astra.", "gpt-6.2-astra", "."],
    ["@command-r?)", "command-r", "?)"],
    ["@Ada", "Ada", ""],
  ])("splits %s into handle and suffix", (text, handle, suffix) => {
    expect(findMentionTokens(text)).toEqual([
      { raw: text, token: text.slice(1), handle, suffix, offset: 0 },
    ]);
  });

  it("keeps a handle that merely ends in s", () => {
    expect(handlesIn("@atlas and @james's")).toEqual(["atlas", "james"]);
  });
});

describe("replaceMentions", () => {
  it("rewrites mentions and leaves a null answer as written", () => {
    const result = replaceMentions(
      "@a, meet @b and @c",
      ({ handle, suffix }) => (handle === "b" ? null : `<${handle}>${suffix}`),
    );

    expect(result).toBe("<a>, meet @b and <c>");
  });

  it("never offers e-mail addresses to the callback", () => {
    const seen: string[] = [];
    const text = "mail bob@chat.io, then ask @chat";

    replaceMentions(text, ({ handle }) => {
      seen.push(handle);
      return null;
    });

    expect(seen).toEqual(["chat"]);
  });
});
