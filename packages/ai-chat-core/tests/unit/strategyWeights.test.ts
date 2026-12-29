import { afterEach, describe, expect, it, spyOn } from "bun:test";
import type { ContextMessage } from "@/types/orchestrator.js";
import { determineInteractionStrategy } from "@/utils/orchestrator/interactionStrategy.js";

const self = {
  id: "A",
  name: "Test",
  displayName: "A",
  alias: "a",
  normalizedAlias: "a",
};

const aiMessage = (index: number): ContextMessage => ({
  sender: "B",
  senderType: "ai",
  aiId: "B",
  content: `message ${index}`,
  mentionsNormalized: [],
});

/** Strategy picked for a background reply to an AI, for a given roll. */
const strategyFor = (roll: number, aiMessages = 1) => {
  const random = spyOn(Math, "random").mockReturnValue(roll);
  const context = Array.from({ length: aiMessages }, (_, i) => aiMessage(i));
  const { type } = determineInteractionStrategy(
    self,
    context,
    false,
    () => null,
    () => null,
  );
  random.mockRestore();
  return type;
};

describe("determineInteractionStrategy weights", () => {
  afterEach(() => {
    // In case an assertion threw between mock and restore
    (Math.random as { mockRestore?: () => void }).mockRestore?.();
  });

  it("can pick every strategy for a background reply to an AI", () => {
    // The background adjustments push the weight total past 1; an unscaled
    // roll never reached the last two strategies
    const picked = new Set(
      Array.from({ length: 100 }, (_, i) => strategyFor(i / 100)),
    );

    expect([...picked].sort()).toEqual([
      "agree-expand",
      "challenge",
      "direct",
      "question",
      "redirect",
    ]);
  });

  it("makes a long AI run more likely to redirect or ask", () => {
    const countOf = (aiMessages: number) =>
      Array.from({ length: 200 }, (_, i) =>
        strategyFor(i / 200, aiMessages),
      ).filter((type) => type === "redirect" || type === "question").length;

    expect(countOf(8)).toBeGreaterThan(countOf(1));
  });

  it("answers a direct @mention directly whatever the roll", () => {
    const random = spyOn(Math, "random").mockReturnValue(0);
    const { type } = determineInteractionStrategy(
      self,
      [{ ...aiMessage(0), mentionsNormalized: ["a"] }],
      false,
      () => null,
      () => null,
    );
    random.mockRestore();

    expect(type).toBe("direct");
  });

  // Pacing and tests pin Math.random, so the order of the rolls is a contract
  it("rolls the strategy, then the energy, then the optional mention", () => {
    const rolls = [0, 0.5, 0.1];
    const random = spyOn(Math, "random").mockImplementation(
      () => rolls.shift() ?? 1,
    );
    const speaker = { id: "B", alias: "bee" };
    const decision = determineInteractionStrategy(
      self,
      [aiMessage(0)],
      false,
      () => speaker,
      (ai) => ai.alias,
    );
    const rollCount = random.mock.calls.length;
    random.mockRestore();

    expect(rollCount).toBe(3);
    expect(decision).toMatchObject({
      type: "agree-expand",
      energy: "normal",
      shouldMention: true,
      targetAI: "bee",
      mentionHandle: "@bee",
    });
  });
});
