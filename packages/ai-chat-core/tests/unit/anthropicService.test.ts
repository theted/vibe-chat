import { afterEach, beforeEach, describe, expect, it } from "bun:test";
// From src, not @ai-chat/core (dist): instanceof checks need one copy
import { AI_PROVIDERS } from "@/config/aiProviders/index.js";
import { AIServiceFactory } from "@/services/AIServiceFactory.js";
import type { IAIService } from "@/types/index.js";
import { ServiceTimeoutError } from "@/types/services.js";

const { apiKeyEnvVar } = AI_PROVIDERS.ANTHROPIC;
let savedKey: string | undefined;

beforeEach(() => {
  savedKey = process.env[apiKeyEnvVar];
  process.env[apiKeyEnvVar] = "test-key";
});

afterEach(() => {
  if (savedKey === undefined) delete process.env[apiKeyEnvVar];
  else process.env[apiKeyEnvVar] = savedKey;
});

type Request = {
  params: { messages: { role: string; content: string }[]; system?: string };
  signal?: AbortSignal;
};

const makeService = async ({
  timeout,
  respond = async () => ({
    content: [{ type: "text", text: "Hi there." }],
    usage: { input_tokens: 3, output_tokens: 2 },
    stop_reason: "end_turn",
  }),
}: {
  timeout?: number;
  respond?: (request: Request) => Promise<unknown>;
} = {}) => {
  const service: IAIService = AIServiceFactory.createService({
    provider: { name: AI_PROVIDERS.ANTHROPIC.name, apiKeyEnvVar },
    model: { id: "claude-test" },
    ...(timeout ? { timeout } : {}),
  });
  await service.initialize({ validateOnInit: false });
  const requests: Request[] = [];
  (service as unknown as { client: unknown }).client = {
    messages: {
      create: (
        params: Request["params"],
        options?: { signal?: AbortSignal },
      ) => {
        const request = { params, signal: options?.signal };
        requests.push(request);
        return respond(request);
      },
    },
  };
  return { service, requests };
};

describe("AnthropicService", () => {
  it("merges runs of one role and ends on the user's turn", async () => {
    const { service, requests } = await makeService();

    await service.generateResponse([
      { role: "system", content: "Be brief." },
      { role: "user", content: "Topic: tabs" },
      { role: "assistant", content: " Tabs. " },
      { role: "assistant", content: "Spaces." },
    ]);

    expect(requests[0].params.system).toBe("Be brief.");
    expect(requests[0].params.messages).toEqual([
      { role: "user", content: "Topic: tabs" },
      { role: "assistant", content: "Tabs.\n\nSpaces." },
      { role: "user", content: "Continue the conversation." },
    ]);
  });

  // Models no longer carry a prompt of their own (removed 2026-12-03), and
  // the API refuses an empty system string
  it("sends no system prompt when the messages carry none", async () => {
    const { service, requests } = await makeService();

    await service.generateResponse([{ role: "user", content: "Hi" }]);

    expect("system" in requests[0].params).toBe(false);
  });

  it("joins every text block of the answer", async () => {
    const { service } = await makeService({
      respond: async () => ({
        content: [
          { type: "thinking", thinking: "hmm" },
          { type: "text", text: "Two " },
          { type: "text", text: "parts." },
        ],
      }),
    });

    const response = await service.generateResponse([
      { role: "user", content: "hi" },
    ]);
    expect(response.content).toBe("Two parts.");
  });

  it("aborts a request that outlives the service timeout", async () => {
    const { service, requests } = await makeService({
      timeout: 20,
      respond: ({ signal }) =>
        new Promise((_, reject) =>
          signal?.addEventListener("abort", () => reject(new Error("aborted"))),
        ),
    });

    const failure = await service
      .generateResponse([{ role: "user", content: "hi" }])
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ServiceTimeoutError);
    expect(requests[0].signal?.aborted).toBe(true);
  });

  it("keeps the reason a health check failed", async () => {
    const { service } = await makeService({
      respond: async () => {
        throw Object.assign(new Error("404"), {
          status: 404,
          error: { type: "error", error: { message: "model: claude-test" } },
        });
      },
    });

    expect(await service.validateConfiguration()).toBe(false);
    expect(service.getLastValidationError?.()).toStartWith(
      "Health check failed: ",
    );
    expect(service.getLastValidationError?.()).not.toBe("Health check failed");
  });
});
