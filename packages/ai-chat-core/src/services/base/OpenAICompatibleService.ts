/**
 * OpenAI-Compatible Service Base Class
 *
 * Every provider that speaks the OpenAI API format. A subclass says where the
 * provider lives (getBaseURL) and which headers it wants (getDefaultHeaders);
 * the model's config picks chat completions or the Responses API.
 */

import OpenAI from "openai";
import { BaseAIService } from "./BaseAIService.js";
import { toServiceAPIError } from "./apiErrors.js";
import { buildChatPayload, readChatText } from "./chatCompletions.js";
import { buildResponsesPayload, readResponsesText } from "./openaiResponses.js";
import type { Message, OpenAIMessage, ServiceResponse } from "@/types/index.js";
import { ServiceError } from "@/types/services.js";
import { mapToOpenAIChat } from "@/utils/aiFormatting.js";

const HEALTH_CHECK_MESSAGES: OpenAIMessage[] = [
  { role: "user", content: "ping" },
];

export abstract class OpenAICompatibleService extends BaseAIService {
  private client?: OpenAI;

  /** The provider's endpoint; undefined leaves OpenAI's own. */
  protected getBaseURL(): string | undefined {
    return undefined;
  }

  /** Headers the provider wants on every request. */
  protected getDefaultHeaders(): Record<string, string> {
    return {};
  }

  /**
   * The one place an OpenAI-compatible client is built. Subclasses describe
   * their provider through the methods above rather than building clients of
   * their own, which is how some ended up ignoring the base URL, headers or
   * timeout.
   */
  protected async performInitialization(): Promise<void> {
    const { apiKeyEnvVar } = this.config.provider;
    const apiKey = process.env[apiKeyEnvVar];
    if (!apiKey) {
      throw new Error(`${apiKeyEnvVar} environment variable is not set`);
    }

    this.client = new OpenAI({
      apiKey,
      baseURL: this.getBaseURL(),
      defaultHeaders: this.getDefaultHeaders(),
      timeout: this.config.timeout,
    });
  }

  protected async performGenerateResponse(
    messages: Message[],
  ): Promise<ServiceResponse> {
    return { content: await this.requestReply(mapToOpenAIChat(messages)) };
  }

  /** A failed request and an unusable reply both throw. */
  protected async performHealthCheck(): Promise<boolean> {
    await this.requestReply(HEALTH_CHECK_MESSAGES, { isHealthCheck: true });
    return true;
  }

  /** One exchange with the model, over whichever API it uses. */
  private async requestReply(
    messages: OpenAIMessage[],
    { isHealthCheck = false } = {},
  ): Promise<string> {
    const { client, name } = this;
    const { model } = this.config;
    if (!client) {
      throw new ServiceError(
        "Client not initialized. Call initialize() first.",
        name,
      );
    }

    try {
      if (model.useResponsesApi) {
        const payload = buildResponsesPayload(model, messages);
        const response = await this.sendRequest(
          { url: `${client.baseURL}/responses`, payload, isHealthCheck },
          (options) => client.responses.create(payload, options),
        );
        return readResponsesText(response, name);
      }

      const payload = buildChatPayload(model, messages);
      const response = await this.sendRequest(
        { url: `${client.baseURL}/chat/completions`, payload, isHealthCheck },
        (options) => client.chat.completions.create(payload, options),
      );
      return readChatText(response, name);
    } catch (error) {
      throw toServiceAPIError(error, name);
    }
  }
}
