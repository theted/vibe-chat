/**
 * Anthropic Service
 *
 * This service handles interactions with the Anthropic API.
 */

import Anthropic from "@anthropic-ai/sdk";
import { BaseAIService } from "./base/BaseAIService.js";
import { DEFAULT_MAX_TOKENS } from "@/config/aiProviders/constants.js";
import type {
  AIServiceConfig,
  Message,
  ServiceResponse,
} from "@/types/index.js";
import { ServiceError } from "@/types/services.js";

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

/**
 * Models with extended thinking enabled return thinking blocks ahead of the
 * answer, so the first block is not necessarily the reply. Concatenate every
 * text block instead of assuming content[0].
 */
const readText = (content: Anthropic.ContentBlock[]): string =>
  content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();

export class AnthropicService extends BaseAIService {
  private client?: Anthropic;

  constructor(config: AIServiceConfig) {
    super(config, "Anthropic");
  }

  protected async performInitialization(): Promise<void> {
    this.client = new Anthropic({
      apiKey: process.env[this.config.provider.apiKeyEnvVar],
    });
  }

  protected async performGenerateResponse(
    messages: Message[],
  ): Promise<ServiceResponse> {
    const system = messages.find(({ role }) => role === "system")?.content;
    const response = await this.createMessage(toAlternatingTurns(messages), {
      system,
    });

    if (!Array.isArray(response?.content)) {
      throw new ServiceError(
        "Failed to parse Anthropic response: unexpected response structure",
        this.name,
      );
    }
    return { content: readText(response.content) };
  }

  protected async performHealthCheck(): Promise<boolean> {
    const response = await this.createMessage(
      [{ role: "user", content: "Hi" }],
      { isHealthCheck: true },
    );
    return Array.isArray(response?.content);
  }

  private createMessage(
    messages: AnthropicMessage[],
    {
      system,
      isHealthCheck = false,
    }: { system?: string; isHealthCheck?: boolean },
  ): Promise<Anthropic.Message> {
    const { client } = this;
    if (!client) {
      throw new ServiceError("Anthropic client not initialized", this.name);
    }

    const { id, maxTokens, temperature } = this.config.model;
    const payload: Anthropic.MessageCreateParamsNonStreaming = {
      model: id,
      messages,
      max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
      // Claude 5-era models reject temperature/top_p/top_k outright (HTTP
      // 400) rather than clamping them, so the parameter is only sent when a
      // model explicitly opts in by declaring one
      ...(temperature === undefined ? {} : { temperature }),
      // The API rejects an empty system prompt
      ...(system ? { system } : {}),
    };

    return this.sendRequest(
      { url: `${client.baseURL}/v1/messages`, payload, isHealthCheck },
      (options) => client.messages.create(payload, options),
    );
  }
}
