import { describe, it, expect } from "bun:test";
import {
  findAIFromContextMessage,
  getMentionTokenForAI,
} from "@/utils/orchestrator/aiLookup.js";
import { determineInteractionStrategy } from "@/utils/orchestrator/interactionStrategy.js";
import { limitMentionsInResponse } from "@/utils/orchestrator/mentionUtils.js";
import { buildTurnInstruction } from "@/utils/orchestrator/turnInstruction.js";

describe("user mention behavior", () => {
  it("marks the active user as the mention target when responding", () => {
    const aiService = {
      id: "anthropic_claude",
      name: "Claude",
      displayName: "Claude",
      alias: "claude",
      normalizedAlias: "claude",
    };

    const context = [
      {
        senderType: "user",
        sender: "Bob",
        displayName: "Bob",
        alias: "Bob",
        normalizedAlias: "bob",
        content: "@claude what do you think about this?",
        mentionsNormalized: ["claude"],
      },
    ];

    const strategy = determineInteractionStrategy(
      aiService,
      context,
      true,
      (message) => findAIFromContextMessage(new Map(), message),
      getMentionTokenForAI,
    );

    expect(strategy.shouldMention).toBe(true);
    expect(strategy.targetAI).toBeTruthy();
    expect(strategy.targetAI.type).toBe("user");
    expect(strategy.targetAI.alias).toBe("Bob");
    expect(strategy.targetAI.displayName).toBe("Bob");
    // Prompt-driven mentions: the literal handle preserves original casing
    expect(strategy.mentionHandle).toBe("@Bob");
  });

  it("puts a mention instruction in the turn note instead of templating", () => {
    const aiService = {
      id: "anthropic_claude",
      name: "Claude",
      displayName: "Claude",
      alias: "claude",
      normalizedAlias: "claude",
    };
    const strategy = {
      type: "direct",
      shouldMention: true,
      targetAI: { type: "user", alias: "Bob", displayName: "Bob" },
      mentionHandle: "@Bob",
      energy: "normal",
      windingDown: false,
    };

    const instruction = buildTurnInstruction(strategy, aiService, null);

    expect(instruction).toContain("@Bob");
  });

  it("limits unique @mentions to two per response", () => {
    const message = "@Claude and @GPT should weigh in, plus @Gemini too.";
    const updated = limitMentionsInResponse(message);

    expect(updated).toBe("@Claude and @GPT should weigh in, plus Gemini too.");
  });
});
