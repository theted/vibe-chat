import { describe, expect, it } from "bun:test";
import { ChatOrchestrator } from "@/orchestrator/ChatOrchestrator.js";
import {
  addFakeAI,
  createGate,
  fromPersonUnanswered,
} from "../helpers/orchestratorFakes.js";

describe("ChatOrchestrator.removeAI", () => {
  it("removes the service and its active entry", () => {
    const orchestrator = new ChatOrchestrator();
    orchestrator.cleanup();
    addFakeAI(orchestrator, "TEST_MODEL_A");
    addFakeAI(orchestrator, "TEST_MODEL_B");

    expect(orchestrator.removeAI("TEST_MODEL_A")).toBe(true);
    expect(orchestrator.aiServices.has("TEST_MODEL_A")).toBe(false);
    expect(orchestrator.activeAIs).toEqual(["TEST_MODEL_B"]);
  });

  it("returns false for unknown ids without touching state", () => {
    const orchestrator = new ChatOrchestrator();
    orchestrator.cleanup();
    addFakeAI(orchestrator, "TEST_MODEL_A");

    expect(orchestrator.removeAI("NOPE")).toBe(false);
    expect(orchestrator.aiServices.has("TEST_MODEL_A")).toBe(true);
    expect(orchestrator.activeAIs).toEqual(["TEST_MODEL_A"]);
  });

  it("drops a reply the model was still writing", async () => {
    const orchestrator = new ChatOrchestrator();
    orchestrator.stopBackgroundConversation();
    const reply = createGate<string>();
    addFakeAI(orchestrator, "TEST_MODEL_A", { reply: () => reply.promise });
    const responses: unknown[] = [];
    orchestrator.on("ai-response", (response) => responses.push(response));
    await orchestrator.handleMessage(fromPersonUnanswered("Anyone here?"));

    const generating = orchestrator.generateAIResponse(
      "TEST_MODEL_A",
      "default",
    );
    orchestrator.removeAI("TEST_MODEL_A");
    reply.release("Me!");
    await generating;

    expect(responses).toEqual([]);
    expect(orchestrator.getLatestPrompt("default")).toBeNull();
    orchestrator.cleanup();
  });
});
