import { expect, it } from "bun:test";
import type { ContextMessage } from "@/types/orchestrator.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import { cleanResponse } from "@/utils/orchestrator/responseCleanup.js";

const createAI = (alias: string): OrchestratorAIService =>
  ({
    id: alias,
    name: alias,
    alias,
    normalizedAlias: alias,
    isActive: true,
  }) as unknown as OrchestratorAIService;

const clean = (response: string, sender: string) => {
  const author = createAI("claude");
  const gemini = createAI("gemini");
  return cleanResponse(response, author, {
    aiServices: new Map([
      ["claude", author],
      ["gemini", gemini],
    ]),
    context: [{ sender, senderType: "user", content: "hi" } as ContextMessage],
    canAddress: () => true,
  });
};

it("never corrects a person's first name into a model", () => {
  expect(clean("Sure, @Gemina Larsson.", "Gemina Larsson")).toBe(
    "Sure, @Gemina Larsson.",
  );
  // With nobody of that name in the room it is a typo for the model
  expect(clean("Sure, @Gemina.", "Ada")).toBe("Sure, @gemini.");
});
