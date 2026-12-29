/**
 * What the services put on the wire. The real SDK clients talk to a local
 * server, so these tests see the exact body and headers a provider would.
 */

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  spyOn,
} from "bun:test";
import type { Server } from "bun";
// From src, not @ai-chat/core (dist), so an edit is tested without a build
import { AI_PROVIDERS } from "@/config/aiProviders/index.js";
import { AIServiceFactory } from "@/services/AIServiceFactory.js";
import type { AIModel, AIProvider, Message } from "@/types/index.js";

const MESSAGES: Message[] = [
  { role: "system", content: "Be brief.", id: "m1" },
  { role: "user", content: "Topic: tabs", timestamp: 1 },
  { role: "assistant", content: "Tabs." },
  { role: "assistant", content: "Spaces." },
];
/** The same turns as sent: only role and content leave the app. */
const SENT_MESSAGES = MESSAGES.map(({ role, content }) => ({ role, content }));

const CHAT_ANSWER = { choices: [{ message: { content: " Hello. " } }] };
const RESPONSES_ANSWER = {
  object: "response",
  output: [
    { type: "reasoning", summary: [] },
    { type: "message", content: [{ type: "output_text", text: " Hello. " }] },
  ],
};
const ANTHROPIC_ANSWER = { content: [{ type: "text", text: " Hello. " }] };

type WireRequest = {
  path: string;
  headers: Headers;
  body: Record<string, unknown>;
};

let server: Server<undefined>;
let requests: WireRequest[] = [];
let answer: () => Response;
const savedEnv = { ...process.env };

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      requests.push({
        path: new URL(request.url).pathname,
        headers: request.headers,
        body: (await request.json()) as Record<string, unknown>,
      });
      return answer();
    },
  });
});

afterAll(() => server.stop(true));

beforeEach(() => {
  requests = [];
  for (const { apiKeyEnvVar } of Object.values(AI_PROVIDERS)) {
    process.env[apiKeyEnvVar] = "test-key";
  }
  delete process.env.OPENROUTER_APP_URL;
  delete process.env.OPENROUTER_APP_NAME;
});

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in savedEnv)) delete process.env[key];
  }
  Object.assign(process.env, savedEnv);
});

const connect = async (
  { name, apiKeyEnvVar }: AIProvider,
  model: AIModel,
  reply: unknown,
  status = 200,
) => {
  answer = () => Response.json(reply, { status });
  const service = AIServiceFactory.createService({
    provider: { name, apiKeyEnvVar },
    model,
  });
  await service.initialize({ validateOnInit: false });
  (service as unknown as { client: { baseURL: string } }).client.baseURL =
    server.url.origin;
  return service;
};

describe("chat completions", () => {
  it("sends the turns, the token limit and the declared temperature", async () => {
    const service = await connect(
      AI_PROVIDERS.DEEPSEEK,
      { id: "ds-1", maxTokens: 900, temperature: 0.4 },
      CHAT_ANSWER,
    );

    expect((await service.generateResponse(MESSAGES)).content).toBe("Hello.");
    expect(requests).toHaveLength(1);
    expect(requests[0].path).toBe("/chat/completions");
    expect(requests[0].headers.get("authorization")).toBe("Bearer test-key");
    expect(requests[0].body).toEqual({
      model: "ds-1",
      messages: SENT_MESSAGES,
      temperature: 0.4,
      max_tokens: 900,
    });
  });

  it("falls back to the default token limit and sends no temperature", async () => {
    const service = await connect(
      AI_PROVIDERS.DEEPSEEK,
      { id: "ds-1" },
      CHAT_ANSWER,
    );

    await service.generateResponse(MESSAGES);

    expect(requests[0].body).toEqual({
      model: "ds-1",
      messages: SENT_MESSAGES,
      max_tokens: 4096,
    });
  });

  it("checks health with the parameters of a real request", async () => {
    const service = await connect(
      AI_PROVIDERS.DEEPSEEK,
      { id: "ds-1", temperature: 0.4 },
      CHAT_ANSWER,
    );

    expect(await service.validateConfiguration()).toBe(true);
    expect(requests.map(({ body }) => body)).toEqual([
      {
        model: "ds-1",
        messages: [{ role: "user", content: "ping" }],
        temperature: 0.4,
        max_tokens: 4096,
      },
    ]);
  });

  it("names the app to OpenRouter", async () => {
    const service = await connect(
      AI_PROVIDERS.GEMINI,
      { id: "google/x" },
      CHAT_ANSWER,
    );

    await service.generateResponse(MESSAGES);

    expect(requests[0].headers.get("x-title")).toBe("AI Chat Application");
    expect(requests[0].headers.has("http-referer")).toBe(false);
  });
});

describe("Responses API", () => {
  const model: AIModel = { id: "gpt-x", useResponsesApi: true };

  it("sends the turns as input, with the declared limits", async () => {
    const service = await connect(
      AI_PROVIDERS.OPENAI,
      { ...model, maxTokens: 900, temperature: 1 },
      RESPONSES_ANSWER,
    );

    expect((await service.generateResponse(MESSAGES)).content).toBe("Hello.");
    expect(requests[0].path).toBe("/responses");
    expect(requests[0].body).toEqual({
      model: "gpt-x",
      input: SENT_MESSAGES,
      temperature: 1,
      max_output_tokens: 900,
    });
  });

  // Unlike chat completions: no default token limit here
  it("sends neither temperature nor token limit when none is declared", async () => {
    const service = await connect(AI_PROVIDERS.OPENAI, model, RESPONSES_ANSWER);

    await service.generateResponse(MESSAGES);

    expect(requests[0].body).toEqual({ model: "gpt-x", input: SENT_MESSAGES });
  });

  it("checks health with the parameters of a real request", async () => {
    const service = await connect(
      AI_PROVIDERS.OPENAI,
      { ...model, maxTokens: 900 },
      RESPONSES_ANSWER,
    );

    expect(await service.validateConfiguration()).toBe(true);
    expect(requests.map(({ body }) => body)).toEqual([
      {
        model: "gpt-x",
        input: [{ role: "user", content: "ping" }],
        max_output_tokens: 900,
      },
    ]);
  });

  // The SDK fills output_text only for bodies marked object: "response"
  it("reads the output blocks of a gateway without output_text", async () => {
    const service = await connect(AI_PROVIDERS.OPENAI, model, {
      output: [
        { type: "reasoning" },
        { content: [{ text: " One. " }, { content: { text: "Two." } }] },
      ],
    });

    const { content } = await service.generateResponse(MESSAGES);
    expect(content).toBe("One.\nTwo.");
  });

  it("reports a failed request and an answer without text", async () => {
    const refused = await connect(
      AI_PROVIDERS.OPENAI,
      model,
      { error: { message: "Quota exceeded" } },
      402,
    );
    await expect(refused.generateResponse(MESSAGES)).rejects.toThrow(
      "API request failed with status 402: Quota exceeded",
    );

    const silent = await connect(AI_PROVIDERS.OPENAI, model, {
      object: "response",
      output: [],
    });
    await expect(silent.generateResponse(MESSAGES)).rejects.toThrow(
      "Invalid API response: missing content",
    );
  });
});

describe("Anthropic Messages API", () => {
  it("sends the system prompt apart from the turns", async () => {
    const service = await connect(
      AI_PROVIDERS.ANTHROPIC,
      { id: "claude-x", maxTokens: 900, temperature: 0.5 },
      ANTHROPIC_ANSWER,
    );

    expect((await service.generateResponse(MESSAGES)).content).toBe("Hello.");
    expect(requests[0].path).toBe("/v1/messages");
    expect(requests[0].headers.get("x-api-key")).toBe("test-key");
    expect(requests[0].body).toEqual({
      model: "claude-x",
      system: "Be brief.",
      messages: [
        { role: "user", content: "Topic: tabs" },
        { role: "assistant", content: "Tabs.\n\nSpaces." },
        { role: "user", content: "Continue the conversation." },
      ],
      max_tokens: 900,
      temperature: 0.5,
    });
  });

  it("checks health without a temperature the model never declared", async () => {
    const service = await connect(
      AI_PROVIDERS.ANTHROPIC,
      { id: "claude-x" },
      ANTHROPIC_ANSWER,
    );

    expect(await service.validateConfiguration()).toBe(true);
    expect(requests.map(({ body }) => body)).toEqual([
      {
        model: "claude-x",
        messages: [{ role: "user", content: "Hi" }],
        max_tokens: 4096,
      },
    ]);
  });

  it("rejects an answer without content", async () => {
    const service = await connect(
      AI_PROVIDERS.ANTHROPIC,
      { id: "claude-x" },
      {},
    );

    await expect(service.generateResponse(MESSAGES)).rejects.toThrow(
      "Failed to parse Anthropic response: unexpected response structure",
    );
  });
});

describe("verbose health-check logging", () => {
  it.each([
    ["/chat/completions", AI_PROVIDERS.DEEPSEEK, CHAT_ANSWER, false],
    ["/responses", AI_PROVIDERS.OPENAI, RESPONSES_ANSWER, true],
  ])(
    "logs both sides of %s",
    async (path, provider, reply, useResponsesApi) => {
      process.env.AI_CHAT_VERBOSE_CONTEXT = "true";
      const service = await connect(
        provider,
        { id: "m-1", useResponsesApi },
        reply,
      );
      const info = spyOn(console, "info").mockImplementation(() => {});

      try {
        await service.generateResponse(MESSAGES);
        expect(info).not.toHaveBeenCalled();

        await service.validateConfiguration();
        const logged = info.mock.calls as [string, Record<string, unknown>][];
        expect(logged.map(([label]) => label)).toEqual([
          "🩺 Health check request",
          "🩺 Health check response",
        ]);
        expect(logged[0][1]).toMatchObject({
          service: service.getName(),
          payload: { model: "m-1" },
        });
        expect(String(logged[0][1].url)).toEndWith(path);
        expect(logged[1][1].response).toMatchObject(reply);
      } finally {
        info.mockRestore();
      }
    },
  );
});
