import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useMentionDetection } from "./useMentionDetection";

const detect = (value: string) => {
  const { result } = renderHook(() => useMentionDetection({ current: null }));
  act(() => result.current.detectMention(value, null));
  return result.current;
};

describe("useMentionDetection", () => {
  it.each(["@", "hi @cl", "(@gpt", "@Hugging Fa"])(
    "opens the picker for %p",
    (value) => {
      expect(detect(value).showAIDialog).toBe(true);
    },
  );

  it.each(["mail joe@gmail", "see npm.im/@types", "a+b@c"])(
    "stays closed inside %p",
    (value) => {
      expect(detect(value).showAIDialog).toBe(false);
    },
  );

  it("reads what was typed after the @", () => {
    expect(detect("ask @sonn").currentMention).toBe("sonn");
  });
});
