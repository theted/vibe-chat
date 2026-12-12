/**
 * OpenAI-Compatible Service Base Class
 *
 * This class provides a base implementation for services that use the OpenAI API format.
 * It includes common initialization, message formatting, and request logic that can be
 * shared across multiple providers (OpenAI, Mistral, Deepseek, Grok, etc.).
 */

import OpenAI from "openai";
import { BaseAIService } from "./BaseAIService.js";
import { describeAPIError, toServiceAPIError } from "./apiErrors.js";
import { mapToOpenAIChat } from "@/utils/aiFormatting.js";
import { DEFAULT_MAX_TOKENS } from "@/config/aiProviders/constants.js";
import {
  buildResponsesPayload,
  asResponsesClient,
  ensureResponsesClient,
  extractTextFromResponses,
} from "./openaiResponses.js";
import {
  OpenAICompatibleServiceConfig,
  OpenAIClient,
  OpenAICompletionRequest,
  OpenAICompletionResponse,
  ServiceAPIError,
} from "@/types/services.js";
import {
  Message,
  ServiceResponse,
  ServiceInitOptions,
  AIServiceConfig,
  OpenAIMessage,
} from "@/types/index.js";

/**
 * The text of a chat-completions message: a string, or the text parts of a
 * content array (some providers answer in parts). Null when it is neither.
 */
const readMessageText = (content: unknown): string | null => {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return null;
  return content
    .map((part) =>
      typeof part === "string"
        ? part
        : typeof part?.text === "string"
          ? part.text
          : "",
    )
    .join("")
    .trim();
};

export abstract class OpenAICompatibleService extends BaseAIService {
  protected client: OpenAIClient | null = null;
  protected baseURL?: string;

  constructor(config: AIServiceConfig, name: string) {
    super(config, name);
  }

  /**
   * Get the base URL for the API endpoint
   * Can be overridden by subclasses for custom endpoints
   */
  protected getBaseURL(): string | undefined {
    return (this.config as OpenAICompatibleServiceConfig).baseURL;
  }

  /**
   * Get default headers for API requests
   * Can be overridden by subclasses for custom headers
   */
  protected getDefaultHeaders(): Record<string, string> {
    return (this.config as OpenAICompatibleServiceConfig).defaultHeaders || {};
  }

  /**
   * Extra OpenAI SDK options for this provider (OpenAI's organization and
   * project, for instance). Base URL, headers and timeout are handled by
   * createClient.
   */
  protected getClientOptions(): Partial<
    ConstructorParameters<typeof OpenAI>[0]
  > {
    return {};
  }

  /**
   * The one place an OpenAI-compatible client is built. Subclasses describe
   * their provider through getBaseURL, getDefaultHeaders and getClientOptions
   * rather than building clients of their own, which is how some ended up
   * ignoring the configured base URL, headers or timeout.
   */
  protected createClient(
    apiKey: string,
    options?: ServiceInitOptions,
  ): OpenAIClient {
    const defaultHeaders = this.getDefaultHeaders();
    const timeout = options?.timeout ?? this.config.timeout;
    return new OpenAI({
      apiKey,
      ...this.getClientOptions(),
      ...(this.baseURL ? { baseURL: this.baseURL } : {}),
      ...(Object.keys(defaultHeaders).length > 0 ? { defaultHeaders } : {}),
      ...(timeout ? { timeout } : {}),
    }) as OpenAIClient;
  }

  /**
   * Service-specific initialization logic
   */
  protected async performInitialization(
    options?: ServiceInitOptions,
  ): Promise<void> {
    const apiKey = process.env[this.config.provider.apiKeyEnvVar];
    if (!apiKey) {
      throw new Error(
        `${this.config.provider.apiKeyEnvVar} environment variable is not set`,
      );
    }

    this.baseURL = options?.baseURL || this.getBaseURL();
    this.client = this.createClient(apiKey, options);
  }

  /**
   * Format messages for OpenAI-compatible API
   */
  protected formatMessages(messages: Message[]): OpenAIMessage[] {
    return mapToOpenAIChat(messages);
  }

  /**
   * Prepare the request parameters for the API call
   * Can be overridden by subclasses for custom parameters
   */
  protected prepareRequestParams(
    formattedMessages: OpenAIMessage[],
    context?: Record<string, unknown>,
  ): OpenAICompletionRequest {
    // A model that declares no temperature sends none and gets the
    // provider's default, as on the Responses path and for Anthropic.
    // Several models reject the parameter outright.
    const { temperature } = this.config.model;
    const baseParams: OpenAICompletionRequest = {
      model: this.getModel(),
      messages: formattedMessages,
      ...(temperature === undefined ? {} : { temperature }),
      max_tokens: this.config.model.maxTokens ?? DEFAULT_MAX_TOKENS,
    };

    // Apply any context-specific parameters
    if (context?.temperature !== undefined) {
      baseParams.temperature = Number(context.temperature);
    }

    if (context?.maxTokens !== undefined) {
      baseParams.max_tokens = Number(context.maxTokens);
    }

    return baseParams;
  }

  /**
   * Process messages for service-specific requirements
   * Can be overridden by subclasses for custom message processing
   */
  protected processMessages(messages: OpenAIMessage[]): OpenAIMessage[] {
    // Default implementation - no processing needed
    return messages;
  }

  protected usesResponsesAPI(): boolean {
    return Boolean(
      (this.config.model as { useResponsesApi?: boolean }).useResponsesApi,
    );
  }

  protected async makeResponsesAPIRequest(
    messages: OpenAIMessage[],
    context?: Record<string, unknown>,
  ): Promise<ServiceResponse> {
    const client = ensureResponsesClient(this.client, this.name);

    // No default here: OpenAI's reasoning models (o3, o4-mini, gpt-5-mini)
    // reject any temperature, so a model without one sends none
    const temperatureRaw =
      context?.temperature ?? this.config.model.temperature;
    const temperature =
      temperatureRaw === undefined ? undefined : Number(temperatureRaw);
    const maxTokensRaw = context?.maxTokens ?? this.config.model.maxTokens;
    const maxTokens =
      typeof maxTokensRaw === "number"
        ? maxTokensRaw
        : typeof maxTokensRaw === "string"
          ? Number(maxTokensRaw)
          : undefined;
    const reasoningEffort = (
      context as { reasoningEffort?: string } | undefined
    )?.reasoningEffort;
    const payload = buildResponsesPayload({
      model: this.getModel(),
      messages,
      temperature,
      maxTokens,
      reasoningEffort,
    });

    const response = await this.requestResponses(client, payload);
    const content = extractTextFromResponses(response, this.name);

    return {
      content,
      model: response?.model || this.getModel(),
      rawResponse: response,
    };
  }

  /**
   * One Responses API call, bounded like chat completions (a hung call would
   * otherwise hold its response-queue slot for good) and failing with the
   * same error type.
   */
  private async requestResponses(
    client: OpenAIClient,
    payload: ReturnType<typeof buildResponsesPayload>,
  ) {
    try {
      return await this.withRequestTimeout((signal) =>
        asResponsesClient(client).responses.create(payload, { signal }),
      );
    } catch (error) {
      throw toServiceAPIError(error, this.name);
    }
  }

  /**
   * Make the API request to the OpenAI-compatible endpoint
   */
  protected async makeAPIRequest(
    params: OpenAICompletionRequest,
  ): Promise<OpenAICompletionResponse> {
    if (!this.client) {
      throw new ServiceAPIError(
        "Client not initialized. Call initialize() first.",
        this.name,
      );
    }

    const client = this.client;
    try {
      return await this.withRequestTimeout((signal) =>
        client.chat.completions.create(params, { signal }),
      );
    } catch (error) {
      throw toServiceAPIError(error, this.name);
    }
  }

  /**
   * Parse the API response and extract the content
   */
  protected parseResponse(
    apiResponse: OpenAICompletionResponse,
  ): ServiceResponse {
    // Some gateways (OpenRouter among them) answer 200 with an error body
    const response = apiResponse as OpenAICompletionResponse & {
      error?: unknown;
    };
    const choice = response?.choices?.[0];
    if (!choice) {
      const providerError = response?.error
        ? describeAPIError({ error: response.error })
        : null;
      throw new ServiceAPIError(
        providerError
          ? `Provider returned an error: ${providerError}`
          : "Invalid API response: no choices",
        this.name,
        undefined,
        apiResponse,
      );
    }

    const content = readMessageText(choice.message?.content);
    if (content === null) {
      throw new ServiceAPIError(
        "Invalid API response: missing content",
        this.name,
        undefined,
        apiResponse,
      );
    }
    if (!content) {
      throw new ServiceAPIError(
        "Model returned an empty response",
        this.name,
        undefined,
        apiResponse,
      );
    }

    return {
      content,
      usage: response.usage
        ? {
            promptTokens: response.usage.prompt_tokens,
            completionTokens: response.usage.completion_tokens,
            totalTokens: response.usage.total_tokens,
          }
        : undefined,
      model: response.model,
      finishReason: choice.finish_reason,
      rawResponse: apiResponse,
    };
  }

  /**
   * Resolve the API URL for health check logging.
   */
  protected getHealthCheckURL(path: string): string {
    const baseURL = this.baseURL || "https://api.openai.com/v1";
    return `${baseURL.replace(/\/$/, "")}${path}`;
  }

  /**
   * Generate response implementation for OpenAI-compatible services
   */
  protected async performGenerateResponse(
    messages: Message[],
    context?: Record<string, unknown>,
  ): Promise<ServiceResponse> {
    // Format messages for API
    const formattedMessages = this.formatMessages(messages);

    // Process messages for service-specific requirements
    const processedMessages = this.processMessages(formattedMessages);

    if (this.usesResponsesAPI()) {
      return this.makeResponsesAPIRequest(processedMessages, context);
    }

    const requestParams = this.prepareRequestParams(processedMessages, context);
    const apiResponse = await this.makeAPIRequest(requestParams);
    return this.parseResponse(apiResponse);
  }

  /**
   * Health check for OpenAI-compatible services
   */
  protected async performHealthCheck(): Promise<boolean> {
    try {
      if (!this.client) {
        return false;
      }

      // Make a minimal API call to test connectivity
      const testMessage: Message = {
        role: "user",
        content: "ping",
      };

      const formattedMessages = this.formatMessages([testMessage]);
      const processedMessages = this.processMessages(formattedMessages);

      if (this.usesResponsesAPI()) {
        const payload = buildResponsesPayload({
          model: this.getModel(),
          messages: processedMessages,
          temperature: this.config.model.temperature,
          maxTokens: this.config.model.maxTokens,
        });

        const url = this.getHealthCheckURL("/responses");
        this.logHealthCheckDetails("request", { url, payload });
        const client = ensureResponsesClient(this.client, this.name);
        const response = await this.requestResponses(client, payload);
        this.logHealthCheckDetails("response", { url, response });

        const content = extractTextFromResponses(response, this.name);
        return content.length > 0;
      }

      const requestParams = this.prepareRequestParams(processedMessages);
      const url = this.getHealthCheckURL("/chat/completions");
      this.logHealthCheckDetails("request", { url, payload: requestParams });
      const apiResponse = await this.makeAPIRequest(requestParams);
      this.logHealthCheckDetails("response", { url, response: apiResponse });
      const response = this.parseResponse(apiResponse);
      return response.content.length > 0;
    } catch (error) {
      this.lastValidationError = `Health check failed: ${describeAPIError(error)}`;
      return false;
    }
  }

  /**
   * Service-specific shutdown logic
   */
  protected async performShutdown(): Promise<void> {
    this.client = null;
  }

  /**
   * Reset connection by reinitializing the client
   */
  protected async performConnectionReset(): Promise<void> {
    this.client = null;
    await this.performInitialization();
  }

  /**
   * Get service-specific metadata
   */
  getMetadata(): Record<string, unknown> {
    return {
      ...super.getMetadata(),
      baseURL: this.baseURL,
      hasClient: !!this.client,
    };
  }
}
