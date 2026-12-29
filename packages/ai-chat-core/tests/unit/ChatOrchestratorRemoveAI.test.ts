import { describe, expect, it } from "bun:test";
import { ChatOrchestrator } from "@/orchestrator/ChatOrchestrator.js";
import { addFakeAI } from "../helpers/orchestratorFakes.js";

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
});
