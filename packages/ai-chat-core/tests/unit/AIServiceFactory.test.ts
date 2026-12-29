import { afterEach, beforeEach, describe, it, expect } from "bun:test";
import {
  AIServiceFactory,
  AI_PROVIDERS,
  type AIServiceConfig,
  type IAIService,
  type ServiceConstructor,
} from "@ai-chat/core";

class MockAIService implements IAIService {
  name = "MockAIService";

  constructor(public config: AIServiceConfig) {}

  async initialize() {}
  async generateResponse() {
    return { content: "mock response" };
  }
  isConfigured() {
    return true;
  }
  getName() {
    return this.name;
  }
  getModel() {
    return this.config.model.id;
  }
  async validateConfiguration() {
    return true;
  }
}

const configFor = (providerName: string): AIServiceConfig => ({
  provider: { name: providerName, apiKeyEnvVar: "MOCK_API_KEY" },
  model: { id: "mock-model-v1", maxTokens: 123 },
});

let originalRegistry: Record<string, ServiceConstructor>;

beforeEach(() => {
  originalRegistry = AIServiceFactory.__getServiceRegistryForTesting();
});

afterEach(() => {
  AIServiceFactory.__setServiceRegistryForTesting(originalRegistry);
});

describe("AIServiceFactory", () => {
  it("has a service class for every configured provider", () => {
    const configured = Object.values(AI_PROVIDERS).map(({ name }) => name);
    expect(AIServiceFactory.getAvailableProviders().sort()).toEqual(
      configured.sort(),
    );
  });

  describe("createService", () => {
    it("builds the registered class with the given config", () => {
      AIServiceFactory.__setServiceRegistryForTesting({
        MockProvider: MockAIService,
      });
      const config = configFor("MockProvider");

      const service = AIServiceFactory.createService(config);

      expect(service).toBeInstanceOf(MockAIService);
      expect(service.config).toBe(config);
    });

    it("names the unsupported provider and the supported ones", () => {
      AIServiceFactory.__setServiceRegistryForTesting({
        Provider1: MockAIService,
        Provider2: MockAIService,
      });

      // Names are case sensitive
      expect(() =>
        AIServiceFactory.createService(configFor("provider1")),
      ).toThrow(
        "Unsupported AI provider: provider1. Supported providers: Provider1, Provider2",
      );
    });
  });

  describe("createServiceByName", () => {
    it("finds the provider and model by key", () => {
      const [modelKey, model] = Object.entries(AI_PROVIDERS.OPENAI.models)[0];

      const service = AIServiceFactory.createServiceByName("OPENAI", modelKey);

      expect(service.getName()).toBe("OpenAI");
      expect(service.getModel()).toBe(model.id);
    });

    it("throws for an unknown provider or model key", () => {
      expect(() =>
        AIServiceFactory.createServiceByName("UNKNOWN", "MODEL"),
      ).toThrow("Provider not found: UNKNOWN");
      expect(() =>
        AIServiceFactory.createServiceByName("OPENAI", "UNKNOWN_MODEL"),
      ).toThrow("Model not found: UNKNOWN_MODEL for provider OPENAI");
    });
  });

  it("swaps the registry for tests and hands out copies of it", () => {
    const registry = { TestProvider: MockAIService };

    const previous = AIServiceFactory.__setServiceRegistryForTesting(registry);

    expect(previous).toEqual(originalRegistry);
    const current = AIServiceFactory.__getServiceRegistryForTesting();
    expect(current).toEqual(registry);
    expect(current).not.toBe(registry);
  });
});
