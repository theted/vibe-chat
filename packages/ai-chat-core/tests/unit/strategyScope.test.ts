import { describe, expect, it } from "bun:test";
import type { InteractionStrategyDecision } from "@/types/orchestrator.js";
import { scopeStrategy } from "@/utils/orchestrator/strategyScope.js";

const strategy = (
  overrides: Partial<InteractionStrategyDecision> = {},
): InteractionStrategyDecision => ({
  type: "challenge",
  weight: 1,
  shouldMention: true,
  targetAI: "gpt-6",
  mentionHandle: "@gpt-6",
  mentionsCurrentAI: false,
  energy: "normal",
  windingDown: false,
  ...overrides,
});

const room = {
  isPrivateChat: false,
  isPrivateGroup: false,
  roomAIs: [],
  isReopening: false,
  isWindingDown: false,
};

describe("scopeStrategy", () => {
  it("leaves the main room's strategy alone", () => {
    expect(scopeStrategy(strategy(), room)).toEqual(strategy());
  });

  it("drops the mention in a 1-1 room", () => {
    expect(
      scopeStrategy(strategy(), { ...room, isPrivateChat: true }),
    ).toMatchObject({
      isPrivateChat: true,
      shouldMention: false,
      mentionHandle: null,
      targetAI: null,
    });
  });

  it("keeps a private group's mention of a member, drops an outsider", () => {
    const members = [{ id: "A", alias: "gpt-6" }];
    const group = { ...room, isPrivateGroup: true, roomAIs: members };

    expect(scopeStrategy(strategy(), group)).toMatchObject({
      isPrivateGroup: true,
      targetAI: "gpt-6",
    });
    expect(
      scopeStrategy(strategy({ targetAI: "claude" }), group),
    ).toMatchObject({ shouldMention: false, targetAI: null });
  });

  it("turns a reopening into a fresh start that answers nobody", () => {
    expect(
      scopeStrategy(strategy(), { ...room, isReopening: true }),
    ).toMatchObject({
      type: "reopen",
      shouldMention: false,
      targetAI: null,
    });
  });

  it("marks a reply in a tiring room as winding down", () => {
    expect(
      scopeStrategy(strategy(), { ...room, isWindingDown: true }).windingDown,
    ).toBe(true);
  });
});
