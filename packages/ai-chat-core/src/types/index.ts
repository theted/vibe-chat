/**
 * Core type definitions for AI Chat Core library
 */

export interface Message {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp?: number;
  id?: string;
}

export interface AIModel {
  id: string;
  maxTokens?: number;
  /** Declare one only when the model accepts it: some reject any value. */
  temperature?: number;
  /** Use OpenAI's Responses API instead of chat completions. */
  useResponsesApi?: boolean;
}

export interface AIProvider {
  name: string;
  models: Record<string, AIModel>;
  apiKeyEnvVar: string;
}

export interface AIServiceConfig {
  provider: Pick<AIProvider, "name" | "apiKeyEnvVar">;
  model: AIModel;
  /** Limit on one model call; DEFAULT_SERVICE_TIMEOUT_MS when not set. */
  timeout?: number;
}

export interface ServiceInitOptions {
  /** Health-check the model before use (default true). */
  validateOnInit?: boolean;
}

export interface ChatFormattingOptions {
  includeSystem?: boolean;
}

/** A message in the OpenAI format. */
export interface OpenAIMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ServiceResponse {
  content: string;
  model?: string;
}

/** One model, ready to chat with. */
export interface IAIService {
  config: AIServiceConfig;
  name: string;

  initialize(options?: ServiceInitOptions): Promise<void>;
  generateResponse(messages: Message[]): Promise<ServiceResponse>;
  isConfigured(): boolean;
  getName(): string;
  getModel(): string;
  validateConfiguration(): Promise<boolean>;
  getLastValidationError?(): string | undefined;
}

export type ServiceConstructor = new (config: AIServiceConfig) => IAIService;
