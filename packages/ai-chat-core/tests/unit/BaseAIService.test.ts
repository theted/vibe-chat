import { afterEach, beforeEach, describe, it, expect } from "bun:test";
import {
  BaseAIService,
  type AIServiceConfig,
  type Message,
} from "@ai-chat/core";

const API_KEY_ENV_VAR = "TEST_AI_SERVICE_API_KEY";
const HELLO: Message[] = [{ role: "user", content: "Hello" }];

class TestAIService extends BaseAIService {
  initializeCallCount = 0;
  generateCallCount = 0;
  initError?: Error;
  generateError?: Error;
  checkHealth: () => boolean = () => true;

  constructor(config: AIServiceConfig) {
    super(config, "TestAIService");
  }

  protected async performInitialization(): Promise<void> {
    this.initializeCallCount++;
    if (this.initError) throw this.initError;
  }

  protected async performGenerateResponse(messages: Message[]) {
    this.generateCallCount++;
    if (this.generateError) throw this.generateError;
    return { content: `Response to ${messages.length} messages` };
  }

  protected async performHealthCheck(): Promise<boolean> {
    return this.checkHealth();
  }
}

const createValidConfig = (): AIServiceConfig => ({
  provider: { name: "TestProvider", apiKeyEnvVar: API_KEY_ENV_VAR },
  model: { id: "test-model-v1" },
});

const createService = () => new TestAIService(createValidConfig());

const createReadyService = async () => {
  const service = createService();
  await service.initialize({ validateOnInit: false });
  return service;
};

let savedKey: string | undefined;

beforeEach(() => {
  savedKey = process.env[API_KEY_ENV_VAR];
  process.env[API_KEY_ENV_VAR] = "test-api-key";
});

afterEach(() => {
  if (savedKey === undefined) delete process.env[API_KEY_ENV_VAR];
  else process.env[API_KEY_ENV_VAR] = savedKey;
});

describe("BaseAIService", () => {
  describe("constructor", () => {
    it("stores config and name", () => {
      const config = createValidConfig();
      const service = new TestAIService(config);

      expect(service.config).toBe(config);
      expect(service.getName()).toBe("TestAIService");
      expect(service.getModel()).toBe("test-model-v1");
    });

    const { provider, model } = createValidConfig();
    it.each<[string, AIServiceConfig]>([
      [
        "Provider name is required",
        { provider: { ...provider, name: "" }, model },
      ],
      ["Model ID is required", { provider, model: { id: "" } }],
      [
        "API key environment variable is required",
        { provider: { ...provider, apiKeyEnvVar: "" }, model },
      ],
    ])("rejects a config: %s", (message, config) => {
      expect(() => new TestAIService(config)).toThrow(message);
    });
  });

  describe("initialize", () => {
    it("skips the health check when validateOnInit is false", async () => {
      const service = createService();
      service.checkHealth = () => false;
      await service.initialize({ validateOnInit: false });

      expect(service.initializeCallCount).toBe(1);
      expect((await service.generateResponse(HELLO)).content).toBeTruthy();
    });

    it("checks health by default", async () => {
      const service = createService();
      await service.initialize();
      expect((await service.generateResponse(HELLO)).content).toBeTruthy();

      const unhealthy = createService();
      unhealthy.checkHealth = () => false;
      await expect(unhealthy.initialize()).rejects.toThrow(
        "Failed to initialize TestAIService: Service configuration validation failed: Health check failed",
      );
      await expect(unhealthy.generateResponse(HELLO)).rejects.toThrow(
        "not initialized",
      );
    });

    it("says why the client could not be set up", async () => {
      const service = createService();
      service.initError = new Error("Initialization failed");

      await expect(
        service.initialize({ validateOnInit: false }),
      ).rejects.toThrow(
        "Failed to initialize TestAIService: Initialization failed",
      );
    });
  });

  describe("generateResponse", () => {
    it("throws when not initialized", async () => {
      await expect(createService().generateResponse(HELLO)).rejects.toThrow(
        "Service TestAIService is not initialized. Call initialize() first.",
      );
    });

    it("throws when not configured", async () => {
      const service = await createReadyService();
      delete process.env[API_KEY_ENV_VAR];

      await expect(service.generateResponse(HELLO)).rejects.toThrow(
        "Service TestAIService is not properly configured",
      );
    });

    it("returns the subclass's reply with the model id", async () => {
      const service = await createReadyService();

      const response = await service.generateResponse([
        ...HELLO,
        { role: "assistant", content: "Hi there" },
      ]);

      expect(service.generateCallCount).toBe(1);
      expect(response).toEqual({
        content: "Response to 2 messages",
        model: "test-model-v1",
      });
    });

    it("passes a failure through", async () => {
      const service = await createReadyService();
      service.generateError = new Error("Generation failed");

      await expect(service.generateResponse(HELLO)).rejects.toBe(
        service.generateError,
      );
    });
  });

  it("is configured when the API key is set", () => {
    const service = createService();
    expect(service.isConfigured()).toBe(true);

    delete process.env[API_KEY_ENV_VAR];
    expect(service.isConfigured()).toBe(false);
  });

  describe("validateConfiguration", () => {
    it("passes when configured and healthy", async () => {
      const service = createService();

      expect(await service.validateConfiguration()).toBe(true);
      expect(service.getLastValidationError()).toBeUndefined();
    });

    it("names a missing API key", async () => {
      delete process.env[API_KEY_ENV_VAR];
      const service = createService();

      expect(await service.validateConfiguration()).toBe(false);
      expect(service.getLastValidationError()).toBe(
        "Service is not properly configured (missing API key or config)",
      );
    });

    it("keeps the reason a health check failed", async () => {
      const service = createService();
      service.checkHealth = () => false;
      expect(await service.validateConfiguration()).toBe(false);
      expect(service.getLastValidationError()).toBe("Health check failed");

      service.checkHealth = () => {
        throw new Error("socket hang up");
      };
      expect(await service.validateConfiguration()).toBe(false);
      expect(service.getLastValidationError()).toBe(
        "Health check failed: socket hang up",
      );
    });
  });
});
