/**
 * OpenAI-compatible services against a stubbed client: what goes out, how
 * odd responses come back, and how the client itself is built.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
// From src, not @ai-chat/core (dist): instanceof checks need one copy
import { AI_PROVIDERS } from "@/config/aiProviders/index.js";
import { AIServiceFactory } from "@/services/AIServiceFactory.js";
import type { AIServiceConfig, IAIService } from "@/types/index.js";
import { ServiceAPIError } from "@/types/services.js";

const ENV_KEYS = [
  "DEEPSEEK_API_KEY",
  "OPENAI_API_KEY",
  "OPENROUTER_API_KEY",
  "Z_API_KEY",
  "Z_BASE_URL",
  "ZAI_BASE_URL",
  "OPENROUTER_APP_URL",
  "OPENROUTER_APP_NAME",
];
const savedEnv = new Map<string, string | undefined>();

beforeEach(() => {
  for (const key of ENV_KEYS) savedEnv.set(key, process.env[key]);
  for (const key of ENV_KEYS) delete process.env[key];
  for (const { apiKeyEnvVar } of Object.values(AI_PROVIDERS)) {
    if (!savedEnv.has(apiKeyEnvVar)) {
      savedEnv.set(apiKeyEnvVar, process.env[apiKeyEnvVar]);
    }
    process.env[apiKeyEnvVar] = "test-key";
  }
});

afterEach(() => {
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  savedEnv.clear();
});

type ClientInternals = {
  baseURL?: string;
  organization?: string | null;
  project?: string | null;
  timeout?: number;
  _options?: { defaultHeaders?: Record<string, string> };
};

const internalsOf = (service: IAIService) =>
  (service as unknown as { client: ClientInternals }).client;

const configFor = (
  providerName: string,
  model: AIServiceConfig["model"],
  extra: Record<string, unknown> = {},
): AIServiceConfig =>
  ({
    provider: {
      name: providerName,
      apiKeyEnvVar:
        Object.values(AI_PROVIDERS).find(({ name }) => name === providerName)
          ?.apiKeyEnvVar ?? "TEST_KEY",
    },
    model,
    ...extra,
  }) as AIServiceConfig;

const initialised = async (config: AIServiceConfig) => {
  const service = AIServiceFactory.createService(config);
  await service.initialize({ validateOnInit: false });
  return service;
};

/** Swap in a client whose chat completion answers with `respond`. */
const stubCompletions = (
  service: IAIService,
  respond: (params: Record<string, unknown>) => unknown,
) => {
  const requests: Record<string, unknown>[] = [];
  (service as unknown as { client: unknown }).client = {
    chat: {
      completions: {
        create: async (params: Record<string, unknown>) => {
          requests.push(params);
          return respond(params);
        },
      },
    },
  };
  return requests;
};

const answer = (content: unknown) => ({
  model: "m",
  choices: [{ index: 0, message: { role: "assistant", content } }],
});

const ask = (service: IAIService) =>
  service.generateResponse([{ role: "user", content: "hi" }]);

describe("chat-completions responses", () => {
  const deepseek = () => initialised(configFor("DeepSeek", { id: "ds-1" }));

  it("returns the trimmed text", async () => {
    const service = await deepseek();
    stubCompletions(service, () => answer("  Hello.  "));

    expect((await ask(service)).content).toBe("Hello.");
  });

  it("joins the text parts of a content array", async () => {
    const service = await deepseek();
    stubCompletions(service, () =>
      answer([
        { type: "text", text: "Hel" },
        { type: "image_url", image_url: { url: "x" } },
        { type: "text", text: "lo." },
      ]),
    );

    expect((await ask(service)).content).toBe("Hello.");
  });

  it("surfaces an error the gateway sent with a 200", async () => {
    const service = await deepseek();
    stubCompletions(service, () => ({
      error: { message: "No endpoints found for ds-1", code: 404 },
    }));

    await expect(ask(service)).rejects.toThrow(
      "Provider returned an error: No endpoints found for ds-1",
    );
  });

  it("tells an empty reply apart from a malformed one", async () => {
    const service = await deepseek();
    stubCompletions(service, () => answer("   "));
    await expect(ask(service)).rejects.toThrow(
      "Model returned an empty response",
    );

    stubCompletions(service, () => answer({ unexpected: true }));
    await expect(ask(service)).rejects.toThrow(
      "Invalid API response: missing content",
    );
  });

  it("puts the provider's explanation in a failed request's error", async () => {
    const service = await deepseek();
    stubCompletions(service, () => {
      throw Object.assign(new Error("402"), {
        status: 402,
        error: { message: "Insufficient Balance" },
      });
    });

    const failure = await ask(service).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ServiceAPIError);
    expect((failure as Error).message).toBe(
      "API request failed with status 402: Insufficient Balance",
    );
  });
});

describe("request parameters", () => {
  it("sends no temperature for a model that declares none", async () => {
    const service = await initialised(configFor("DeepSeek", { id: "ds-1" }));
    const requests = stubCompletions(service, () => answer("ok"));

    await ask(service);

    expect(requests[0]).not.toHaveProperty("temperature");
  });

  it("sends a declared temperature of 0 as 0", async () => {
    const service = await initialised(
      configFor("DeepSeek", { id: "ds-1", temperature: 0 }),
    );
    const requests = stubCompletions(service, () => answer("ok"));

    await ask(service);

    expect(requests[0].temperature).toBe(0);
  });
});

describe("health check", () => {
  it("keeps the provider's reason when it fails", async () => {
    const service = await initialised(configFor("DeepSeek", { id: "ds-1" }));
    stubCompletions(service, () => {
      throw Object.assign(new Error("404"), {
        status: 404,
        error: { message: "Model Not Exist" },
      });
    });

    expect(await service.validateConfiguration()).toBe(false);
    expect(service.getLastValidationError()).toBe(
      "Health check failed: API request failed with status 404: Model Not Exist",
    );
  });
});

describe("client construction", () => {
  it("points a direct provider at its own endpoint", async () => {
    const service = await initialised(configFor("DeepSeek", { id: "ds-1" }));
    expect(internalsOf(service).baseURL).toBe("https://api.deepseek.com/v1");
    // Used for health-check logging; it used to be undefined here
    expect((service as unknown as { baseURL: string }).baseURL).toBe(
      "https://api.deepseek.com/v1",
    );
  });

  it("passes a configured timeout and headers to every provider", async () => {
    const service = await initialised(
      configFor(
        "DeepSeek",
        { id: "ds-1" },
        { timeout: 1234, defaultHeaders: { "X-Trace": "on" } },
      ),
    );
    const client = internalsOf(service);
    expect(client.timeout).toBe(1234);
    expect(client._options?.defaultHeaders).toEqual({ "X-Trace": "on" });
  });

  it("gives OpenAI its organization and project", async () => {
    const service = await initialised(
      configFor(
        "OpenAI",
        { id: "gpt-x" },
        { organization: "org-1", project: "proj-1" },
      ),
    );
    expect(internalsOf(service)).toMatchObject({
      organization: "org-1",
      project: "proj-1",
    });
  });

  it("sends OpenRouter a referer only when the app names one", async () => {
    const config = configFor(AI_PROVIDERS.GEMINI.name, { id: "google/x" });
    const anonymous = await initialised(config);
    expect(internalsOf(anonymous)._options?.defaultHeaders).toEqual({
      "X-Title": "AI Chat Application",
    });

    process.env.OPENROUTER_APP_URL = "https://vibe.example";
    process.env.OPENROUTER_APP_NAME = "Vibe Chat";
    const named = await initialised(config);
    expect(internalsOf(named)).toMatchObject({
      baseURL: "https://openrouter.ai/api/v1",
      _options: {
        defaultHeaders: {
          "HTTP-Referer": "https://vibe.example",
          "X-Title": "Vibe Chat",
        },
      },
    });
  });

  it("lets Z_BASE_URL move the Z.ai endpoint", async () => {
    const config = configFor(AI_PROVIDERS.ZAI.name, { id: "glm-x" });
    expect(internalsOf(await initialised(config)).baseURL).toBe(
      "https://api.z.ai/api/paas/v4",
    );

    process.env.Z_BASE_URL = "https://z.example/v4";
    expect(internalsOf(await initialised(config)).baseURL).toBe(
      "https://z.example/v4",
    );
  });
});

describe("AIServiceFactory registry", () => {
  it("has a service class for every configured provider", () => {
    const missing = Object.entries(AI_PROVIDERS)
      .filter(([, { name }]) => !AIServiceFactory.isProviderSupported(name))
      .map(([key]) => key);
    expect(missing).toEqual([]);
  });
});
