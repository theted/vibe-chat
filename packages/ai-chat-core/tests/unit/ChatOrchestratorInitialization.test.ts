import { afterEach, beforeEach, describe, it, expect } from "bun:test";
import { ChatOrchestrator } from "@ai-chat/core";
import {
  installMockRegistry,
  MockAIService,
  mockAISlots,
  NO_BACKGROUND,
} from "../helpers/orchestratorTestUtils.js";

const SKIP_HEALTHCHECK_ENV = "AI_CHAT_SKIP_HEALTHCHECK";

let activeInitializations = 0;
let maxConcurrentInitializations = 0;

/** Takes a moment to initialize, and counts how many do so at once. */
class SlowMockService extends MockAIService {
  protected async performInitialization(): Promise<void> {
    activeInitializations += 1;
    maxConcurrentInitializations = Math.max(
      maxConcurrentInitializations,
      activeInitializations,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    activeInitializations -= 1;
  }
}

let restoreRegistry: () => void;
let previousSkipHealthcheck: string | undefined;

beforeEach(() => {
  activeInitializations = 0;
  maxConcurrentInitializations = 0;
  restoreRegistry = installMockRegistry(SlowMockService);
  previousSkipHealthcheck = process.env[SKIP_HEALTHCHECK_ENV];
  process.env[SKIP_HEALTHCHECK_ENV] = "true";
});

afterEach(() => {
  restoreRegistry();
  if (previousSkipHealthcheck === undefined) {
    delete process.env[SKIP_HEALTHCHECK_ENV];
  } else {
    process.env[SKIP_HEALTHCHECK_ENV] = previousSkipHealthcheck;
  }
});

describe("ChatOrchestrator initialization", () => {
  it("limits parallel AI initialization to the concurrency cap", async () => {
    const configs = mockAISlots(10);

    const orchestrator = new ChatOrchestrator(NO_BACKGROUND);

    await orchestrator.initializeAIs(configs);

    expect(orchestrator.aiServices.size).toBe(configs.length);
    expect(maxConcurrentInitializations <= 8).toBeTruthy();
    expect(
      maxConcurrentInitializations >= Math.min(2, configs.length),
    ).toBeTruthy();

    orchestrator.cleanup();
  });

  it("keeps one entry for a model that is initialized twice", async () => {
    const configs = mockAISlots(3);
    const orchestrator = new ChatOrchestrator(NO_BACKGROUND);

    await orchestrator.initializeAIs(configs);
    const idsAfterFirst = [...orchestrator.activeAIs];
    const results = await orchestrator.initializeAIs([configs[1]]);

    expect(results.map((result) => result.status)).toEqual(["ok"]);
    expect(orchestrator.activeAIs).toEqual(idsAfterFirst);
    expect([...orchestrator.aiServices.keys()]).toEqual(idsAfterFirst);

    orchestrator.cleanup();
  });
});
