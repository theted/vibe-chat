/**
 * Core type definitions for AI Chat Core library
 */

// Base message structure
export interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: number;
  id?: string;
  metadata?: Record<string, unknown>;
}

// AI Model configuration
export interface AIModel {
  id: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  useResponsesApi?: boolean;
}

// Provider configuration
export interface AIProvider {
  name: string;
  models: Record<string, AIModel>;
  apiKeyEnvVar: string;
}

// Service configuration with generic provider/model types
export interface AIServiceConfig<
  P extends string = string,
  M extends string = string,
> {
  provider: {
    name: P;
    apiKeyEnvVar: string;
  };
  model: AIModel & { id: M };
  timeout?: number;
}

// Service initialization options
export interface ServiceInitOptions {
  apiKey?: string;
  baseURL?: string;
  timeout?: number;
  validateOnInit?: boolean;
}

// Chat formatting options
export interface ChatFormattingOptions {
  includeSystem?: boolean;
}

// OpenAI compatible message format
export interface OpenAIMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

// Provider-specific response types
export interface ServiceResponse<T = unknown> {
  content: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  model?: string;
  finishReason?: string;
  rawResponse?: T;
}

// Logger levels

// Message broker event types

// Base AI Service interface
export interface IAIService {
  config: AIServiceConfig;
  name: string;

  initialize(options?: ServiceInitOptions): Promise<void>;
  generateResponse(
    messages: Message[],
    context?: Record<string, unknown>,
  ): Promise<ServiceResponse>;
  isConfigured(): boolean;
  isInitialized?(): boolean;
  getName(): string;
  getModel(): string;
  getEnhancedSystemPrompt(additionalContext?: string): string;
  validateConfiguration(): Promise<boolean>;
  getLastValidationError?(): string | undefined;
  getConfig?(): AIServiceConfig;
  shutdown?(): Promise<void>;
}

// Service factory types
export type { ServiceConstructor } from "./services.js";

// Service-specific configuration types
export interface AnthropicServiceConfig extends AIServiceConfig {
  provider: {
    name: "anthropic";
    displayName: string;
    apiKeyEnvVar: string;
  };
}

// Error types
export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly errorType:
      | "configuration"
      | "api_error"
      | "initialization"
      | "invalid_input"
      | "response_parsing",
    public readonly service?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
