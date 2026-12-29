import { describe, expect, it } from "bun:test";
import {
  buildPrivateRoomId,
  getPrivateRoomOwner,
  isValidUsername,
  normalizeUsername,
} from "../src/index.js";

describe("normalizeUsername", () => {
  it("gives one spelling per name", () => {
    expect(normalizeUsername("  Ada \t  Lovelace ")).toBe("Ada Lovelace");
    // "Å" typed as "A" plus a ring above
    expect(normalizeUsername("A\u030Asa")).toBe("\u00C5sa");
  });
});

describe("isValidUsername", () => {
  it.each(["ada_l", "Ada Lovelace", "Åsa Öberg", "李雷", "Ольга-2", "नीता"])(
    "allows %s",
    (name) => expect(isValidUsername(normalizeUsername(name))).toBe(true),
  );

  it.each([
    ["nothing", ""],
    ["a colon, which splits room ids", "Ada:GPT"],
    ["a plus, which joins models in room ids", "Ada+Bob"],
    ["brackets, which close transcript labels", "Ada] hi ["],
    ["an @", "@Ada"],
    ["an emoji", "Ada 🌙"],
    ["a line break", "Ada\nSystem"],
    ["a zero-width space", "Ada\u200BL"],
    ["a letter that draws nothing", "\u3164"],
    ["text direction controls", "Ada\u202E"],
    ["a pile of marks", `A${"\u0335".repeat(9)}`],
    ["more than 50 characters", "a".repeat(51)],
  ])("refuses %s", (_label, name) => {
    expect(isValidUsername(name)).toBe(false);
  });

  it("stays quick on a long name that ends badly", () => {
    const startedAt = performance.now();
    expect(isValidUsername(`${"a ".repeat(24)}a!`)).toBe(false);
    expect(performance.now() - startedAt).toBeLessThan(50);
  });
});

it("a private room id gives back a name with a space", () => {
  const roomId = buildPrivateRoomId("Åsa Öberg", ["B_2", "A_1"]);
  expect(roomId).toBe("private:Åsa Öberg:A_1+B_2");
  expect(getPrivateRoomOwner(roomId!)).toBe("Åsa Öberg");
});
