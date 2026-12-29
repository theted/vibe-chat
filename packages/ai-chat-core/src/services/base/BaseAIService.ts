/**
 * Base AI Service
 *
 * What every provider's service shares: the config check, initialization,
 * the health check and the timeout on each request. Subclasses connect their
 * SDK client, ask it for a reply and check that it answers.
 */

import { describeAPIError } from "./apiErrors.js";
import type {
  AIServiceConfig,
  IAIService,
  Message,
  ServiceInitOptions,
  ServiceResponse,
} from "@/types/index.js";
import { ServiceError } from "@/types/services.js";
import { getEnvFlag, parseBooleanEnvFlag } from "@/utils/stringUtils.js";
import { resolveServiceTimeout, runWithTimeout } from "@/utils/timeout.js";

type RequestInfo = {
  url: string;
  payload: unknown;
  /** Health checks log both sides of the exchange in verbose mode. */
  isHealthCheck: boolean;
};

export abstract class BaseAIService implements IAIService {
  private initialized = false;
  private lastValidationError?: string;

  constructor(
    public readonly config: AIServiceConfig,
    public readonly name: string = "BaseAIService",
  ) {
    if (!config?.provider?.name) {
      throw new ServiceError("Provider name is required", name);
    }
    if (!config.model?.id) {
      throw new ServiceError("Model ID is required", name);
    }
    if (!config.provider.apiKeyEnvVar) {
      throw new ServiceError("API key environment variable is required", name);
    }
  }

  /** Create the provider's client. */
  protected abstract performInitialization(): Promise<void>;

  /** Ask the model for its reply to the conversation. */
  protected abstract performGenerateResponse(
    messages: Message[],
  ): Promise<ServiceResponse>;

  /** Make a minimal real request; false or a throw means unhealthy. */
  protected abstract performHealthCheck(): Promise<boolean>;

  /**
   * Prepare the service for use, by default with a health check.
   *
   * @throws {ServiceError} when the client cannot be built or the check fails
   */
  async initialize({
    validateOnInit = true,
  }: ServiceInitOptions = {}): Promise<void> {
    try {
      await this.performInitialization();
      if (validateOnInit && !(await this.validateConfiguration())) {
        throw new ServiceError(
          `Service configuration validation failed: ${this.lastValidationError}`,
          this.name,
        );
      }
      this.initialized = true;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ServiceError(
        `Failed to initialize ${this.name}: ${reason}`,
        this.name,
        { cause: error },
      );
    }
  }

  /**
   * Generate a response based on the conversation history.
   *
   * @throws {ServiceError} before initialize() or without an API key, and
   * whatever the provider's request fails with
   */
  async generateResponse(messages: Message[]): Promise<ServiceResponse> {
    if (!this.initialized) {
      throw new ServiceError(
        `Service ${this.name} is not initialized. Call initialize() first.`,
        this.name,
      );
    }
    if (!this.isConfigured()) {
      throw new ServiceError(
        `Service ${this.name} is not properly configured`,
        this.name,
      );
    }

    const response = await this.performGenerateResponse(messages);
    return { ...response, model: this.getModel() };
  }

  /** Whether the provider's API key is set. */
  isConfigured(): boolean {
    return Boolean(process.env[this.config.provider.apiKeyEnvVar]);
  }

  getName(): string {
    return this.name;
  }

  getModel(): string {
    return this.config.model.id;
  }

  /**
   * Check the API key and make one real request. The reason for a failure is
   * kept for getLastValidationError: the server records it when it drops the
   * model, and "Health check failed" alone hides a wrong model id or a 402.
   */
  async validateConfiguration(): Promise<boolean> {
    this.lastValidationError = await this.findValidationError();
    return this.lastValidationError === undefined;
  }

  /** Why the most recent validateConfiguration failed. */
  getLastValidationError(): string | undefined {
    return this.lastValidationError;
  }

  private async findValidationError(): Promise<string | undefined> {
    if (!this.isConfigured()) {
      return "Service is not properly configured (missing API key or config)";
    }
    try {
      return (await this.performHealthCheck())
        ? undefined
        : "Health check failed";
    } catch (error) {
      return `Health check failed: ${describeAPIError(error)}`;
    }
  }

  /**
   * Make one API request, bounded by the service's timeout. The signal is
   * handed to the SDK so a timed-out request is aborted (and stops being
   * billed), not just abandoned.
   *
   * @param info - What is sent where, for the health-check log
   * @param request - Starts the request with the given SDK options
   */
  protected async sendRequest<T>(
    { url, payload, isHealthCheck }: RequestInfo,
    request: (options: { signal: AbortSignal }) => Promise<T>,
  ): Promise<T> {
    const log = (label: string, details: Record<string, unknown>) => {
      if (!isHealthCheck) return;
      if (!parseBooleanEnvFlag(getEnvFlag("AI_CHAT_VERBOSE_CONTEXT"))) return;
      console.info(label, { service: this.name, url, ...details });
    };

    log("🩺 Health check request", { payload });
    const response = await runWithTimeout((signal) => request({ signal }), {
      timeoutMs: resolveServiceTimeout(this.config),
      serviceName: this.name,
    });
    log("🩺 Health check response", { response });
    return response;
  }
}
