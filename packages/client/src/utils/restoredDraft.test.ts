import { describe, expect, it } from "vitest";
import { appendRestoredDraft } from "./restoredDraft";

describe("appendRestoredDraft", () => {
  it("fills an empty composer", () => {
    expect(appendRestoredDraft("  ", "hello")).toBe("hello");
  });

  it("keeps what was typed since, and adds the message after it", () => {
    expect(appendRestoredDraft("next thought ", "hello")).toBe(
      "next thought\nhello",
    );
  });

  it("doesn't add a message the draft already holds", () => {
    expect(appendRestoredDraft("hello", "hello")).toBe("hello");
  });
});
