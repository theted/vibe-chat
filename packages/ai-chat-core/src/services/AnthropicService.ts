/**
 * Anthropic Service
 *
 * This service handles interactions with the Anthropic API.
 */

import { BaseAIService } from "./base/BaseAIService.js";
import Anthropic from "@anthropic-ai/sdk";
import type {
  Message,
  ServiceResponse,
  AnthropicServiceConfig,
  ServiceInitOptions,
} from "@/types/index.js";
import { ServiceError } from "@/types/services.js";
import { DEFAULT_MAX_TOKENS } from "@/config/aiProviders/constants.js";

const CONTINUE_PROMPT = "Continue the conversation.";

interface AnthropicMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * The Messages API wants user and assistant turns to alternate and the last
 * one to be the user's (no assistant prefill). The orchestrator's transcript
 * already looks like that; the CLI hands over its conversation as it is,
 * where two AIs in a row are two assistant turns. Runs of one role are
 * merged and a closing user turn is added when needed.
 */
const toAlternatingTurns = (messages: Message[]): AnthropicMessage[] => {
  const turns: AnthropicMessage[] = [];
  for (const { role, content } of messages) {
    if (role === "system") continue;
    const turnRole = role === "user" ? "user" : "assistant";
    const last = turns[turns.length - 1];
    if (last?.role === turnRole) {
      last.content += `\n\n${content.trim()}`;
    } else {
      turns.push({ role: turnRole, content: content.trim() });
    }
  }
  if (turns[turns.length - 1]?.role !== "user") {
    turns.push({ role: "user", content: CONTINUE_PROMPT });
  }
  return turns;
};

export class AnthropicService extends BaseAIService {
  private client: Anthropic | null = null;

  constructor(config: AnthropicServiceConfig) {
    super(config, "Anthropic");
  }

  protected async performInitialization(
    _options?: ServiceInitOptions,
  ): Promise<void> {
    this.client = new Anthropic({
      apiKey: process.env[this.config.provider.apiKeyEnvVar],
    });
  }

  protected async performGenerateResponse(
    messages: Message[],
    _context?: Record<string, unknown>,
  ): Promise<ServiceResponse> {
    const client = this.requireClient();
    const systemMessage = messages.find((msg) => msg.role === "system");
    const systemPrompt =
      systemMessage?.content || this.getEnhancedSystemPrompt();

    const response = await this.withRequestTimeout((signal) =>
      client.messages.create(
        {
          model: this.config.model.id,
          messages: toAlternatingTurns(messages),
          max_tokens: this.config.model.maxTokens ?? DEFAULT_MAX_TOKENS,
          ...this.samplingParams(),
          system: systemPrompt,
        },
        { signal },
      ),
    );

    if (!response?.content || !Array.isArray(response.content)) {
      throw new ServiceError(
        "Failed to parse Anthropic response: unexpected response structure",
        "response_parsing",
        this.name,
      );
    }

    const responseText = this.extractResponseText(response.content);
    const usage = {
      promptTokens: response.usage?.input_tokens || 0,
      completionTokens: response.usage?.output_tokens || 0,
      totalTokens:
        (response.usage?.input_tokens || 0) +
        (response.usage?.output_tokens || 0),
    };

    return {
      content: responseText,
      usage,
      model: this.config.model.id,
      finishReason: response.stop_reason || "completed",
    };
  }

  /**
   * Claude 5-era models reject temperature/top_p/top_k outright (HTTP 400)
   * rather than clamping them, so the parameter is only sent when a model
   * explicitly opts in by declaring one.
   */
  private samplingParams(): { temperature?: number } {
    const { temperature } = this.config.model;
    return temperature === undefined ? {} : { temperature };
  }

  /**
   * Models with extended thinking enabled return thinking blocks ahead of the
   * answer, so the first block is not necessarily the reply. Concatenate every
   * text block instead of assuming content[0].
   */
  private extractResponseText(content: Anthropic.ContentBlock[]): string {
    return content
      .filter(
        (block): block is Extract<Anthropic.ContentBlock, { type: "text" }> =>
          block.type === "text",
      )
      .map((block) => block.text)
      .join("")
      .trim();
  }

  /**
   * Bounded like a reply: the server's background revalidation otherwise
   * had no limit on how long a Claude health check could hang.
   */
  protected async performHealthCheck(): Promise<boolean> {
    const client = this.requireClient();
    const payload = {
      model: this.config.model.id,
      messages: [{ role: "user" as const, content: "Hi" }],
      max_tokens: this.config.model.maxTokens ?? DEFAULT_MAX_TOKENS,
      ...this.samplingParams(),
      system: this.getEnhancedSystemPrompt(),
    };
    const url = "https://api.anthropic.com/v1/messages";
    this.logHealthCheckDetails("request", { url, payload });

    const response = await this.withRequestTimeout((signal) =>
      client.messages.create(payload, { signal }),
    );
    this.logHealthCheckDetails("response", { url, response });

    return Array.isArray(response?.content);
  }

  private requireClient(): Anthropic {
    if (!this.client) {
      throw new ServiceError(
        "Anthropic client not initialized",
        "initialization",
        this.name,
      );
    }
    return this.client;
  }

  protected async performShutdown(): Promise<void> {
    this.client = null;
  }

  protected async performConnectionReset(): Promise<void> {
    this.client = null;
    await this.performInitialization();
  }
}
