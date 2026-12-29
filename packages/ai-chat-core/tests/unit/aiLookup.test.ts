import { describe, it, expect } from "bun:test";
import {
  findAIByNormalizedAlias,
  findAIFromContextMessage,
  type OrchestratorAIService,
} from "@/utils/orchestrator/aiLookup.js";

describe("findAIFromContextMessage", () => {
  it("prefers provider/model metadata over display name collisions", () => {
    const aiServices = new Map([
      [
        "ANTHROPIC_CLAUDE_3_5_HAIKU",
        {
          id: "ANTHROPIC_CLAUDE_3_5_HAIKU",
          displayName: "Claude 3.5 Haiku",
          alias: "claude-3-5-haiku",
          normalizedAlias: "claude35haiku",
          config: { providerKey: "ANTHROPIC", modelKey: "claude-3-5-haiku" },
        },
      ],
      [
        "ANTHROPIC_CLAUDE_3_5_HAIKU_20241022",
        {
          id: "ANTHROPIC_CLAUDE_3_5_HAIKU_20241022",
          displayName: "Claude 3.5 Haiku",
          alias: "haiku-3-5",
          normalizedAlias: "haiku35",
          config: { providerKey: "ANTHROPIC", modelKey: "haiku-3-5" },
        },
      ],
    ]);

    const message = {
      senderType: "ai" as const,
      displayName: "Claude 3.5 Haiku",
      providerKey: "ANTHROPIC",
      modelKey: "haiku-3-5",
    };

    const resolved = findAIFromContextMessage(aiServices, message);

    expect(resolved?.id).toBe("ANTHROPIC_CLAUDE_3_5_HAIKU_20241022");
  });
});

describe("findAIByNormalizedAlias precedence", () => {
  it("prefers an exact alias over an earlier display-name match", () => {
    const services = new Map<string, OrchestratorAIService>([
      // Loaded first, and its display name happens to spell the other's alias
      ["A", { id: "A", normalizedAlias: "sonnet5", displayName: "Opus" }],
      ["B", { id: "B", normalizedAlias: "opus", displayName: "Claude Opus" }],
    ]);

    expect(findAIByNormalizedAlias(services, "opus")?.id).toBe("B");
  });

  it("does not match the provider name every model of a provider shares", () => {
    const services = new Map<string, OrchestratorAIService>([
      ["A", { id: "A", normalizedAlias: "gpt6", name: "OpenAI" }],
      ["B", { id: "B", normalizedAlias: "gpt6mini", name: "OpenAI" }],
    ]);

    expect(findAIByNormalizedAlias(services, "openai")).toBeNull();
  });
});
