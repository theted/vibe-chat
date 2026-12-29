import { describe, expect, it } from "vitest";
import { isAddressedTo } from "./addressed";
import type { Message } from "@/types";

const message = (extra: Partial<Message>): Message => ({
  id: "1",
  sender: "Claude",
  senderType: "ai",
  content: "hello",
  timestamp: 0,
  ...extra,
});

describe("isAddressedTo", () => {
  it.each([
    ["a mention", { content: "@Ada here you go" }],
    ["a mention in another case", { content: "thanks, @ada." }],
    ["a reply to them", { replyToSender: "Ada" }],
  ])("is true for %s", (_label, extra) => {
    expect(isAddressedTo(message(extra), "Ada")).toBe(true);
  });

  it.each([
    ["no mention", { content: "Ada said so" }],
    ["a longer name", { content: "@Adam hi" }],
    ["an email address", { content: "mail bob@Ada.dev" }],
    [
      "their own message",
      { sender: "Ada", senderType: "user" as const, content: "@Ada" },
    ],
  ])("is false for %s", (_label, extra) => {
    expect(isAddressedTo(message(extra), "Ada")).toBe(false);
  });

  it("finds a name with a space, whole", () => {
    const isForAsa = (content: string) =>
      isAddressedTo(message({ content }), "Åsa Öberg");
    expect(isForAsa("nice one, @åsa öberg!")).toBe(true);
    expect(isForAsa("nice one, @Åsa Öbergsson")).toBe(false);
  });

  it("is false for a guest", () => {
    expect(isAddressedTo(message({ content: "@Ada" }), "")).toBe(false);
  });
});
