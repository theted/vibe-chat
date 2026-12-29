/**
 * The provider factory and ChatOrchestrator.initializeAIs with every provider
 * swapped for a mock: no API calls, no keys.
 */

import { afterEach, beforeEach, describe, it, expect } from "bun:test";
import {
  AI_PROVIDERS,
  AIServiceFactory,
  ChatOrchestrator,
  type AIProvider,
} from "@ai-chat/core";
import {
  installMockRegistry,
  MockAIService,
  mockAISlots,
  NO_BACKGROUND,
} from "../helpers/orchestratorTestUtils.js";

const [{ providerKey, modelKey }] = mockAISlots(1);
const providers: Record<string, AIProvider> = AI_PROVIDERS;
const providerConfig = providers[providerKey];

let restoreRegistry: () => void;

beforeEach(() => {
  restoreRegistry = installMockRegistry();
});

afterEach(() => restoreRegistry());

describe("ai-chat-core integration with mocked providers", () => {
  it("creates a mocked service and generates a response", async () => {
    const service = AIServiceFactory.createServiceByName(providerKey, modelKey);
    await service.initialize();

    const response = await service.generateResponse([
      { role: "user", content: "Ping" },
    ]);

    expect(service).toBeInstanceOf(MockAIService);
    expect((service as MockAIService).lastPrompt.at(-1)?.content).toBe("Ping");
    expect(response.content).toBe("Mock response #1");
    expect(response.model).toBe(providerConfig.models[modelKey].id);
  });

  it("initializes ChatOrchestrator services with mocked provider", async () => {
    const orchestrator = new ChatOrchestrator(NO_BACKGROUND);

    await orchestrator.initializeAIs([
      {
        providerKey,
        modelKey,
        displayName: "Mocky",
        alias: "Mocky",
      },
    ]);

    expect(orchestrator.aiServices.size).toBe(1);
    expect(orchestrator.activeAIs.length).toBe(1);

    const [serviceEntry] = Array.from(orchestrator.aiServices.values());
    expect(serviceEntry.displayName).toBe("Mocky");
    expect(serviceEntry.service?.getName()).toBe("MockAIService");

    orchestrator.cleanup();
  });
});
