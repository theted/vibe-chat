/**
 * Shared constants for AI provider configurations
 */

export const DEFAULT_TEMPERATURE = 0.7;
export const DEFAULT_MAX_TOKENS = 4096;
export const SHORT_RESPONSE_MAX_TOKENS = 3500; // Allow Gemini-style providers to respond fully without truncation

/**
 * Google explicitly recommends leaving temperature at 1.0 for every Gemini 3
 * model; lowering it can cause looping or degraded responses.
 */
export const GEMINI_3_TEMPERATURE = 1.0;

/**
 * The key every OpenRouter-served provider declares as its apiKeyEnvVar.
 * It is also how the service factory tells those providers apart.
 */
export const OPENROUTER_API_KEY_ENV_VAR = "OPENROUTER_API_KEY";

/**
 * Base URLs for OpenAI-compatible API providers
 */
export const PROVIDER_BASE_URLS = {
  COHERE: "https://api.cohere.ai/compatibility/v1",
  DEEPSEEK: "https://api.deepseek.com/v1",
  GROK: "https://api.x.ai/v1",
  KIMI: "https://api.moonshot.ai/v1",
  LLAMA: "https://api.llama-api.com/v1",
  MISTRAL: "https://api.mistral.ai/v1",
  PERPLEXITY: "https://api.perplexity.ai",
  // Unused while Qwen runs through OpenRouter. DashScope keys are bound to one
  // region; ours is a US (Virginia) key, which the China and international
  // endpoints reject with 401 "Incorrect API key".
  QWEN: "https://dashscope-us.aliyuncs.com/compatible-mode/v1",
  ZAI: "https://api.z.ai/api/paas/v4",
} as const;

// Upper bound on one model call when the service config sets no `timeout`.
// Generous because reasoning models can think for minutes, but finite so a
// hung call cannot hold a response-queue slot forever.
export const DEFAULT_SERVICE_TIMEOUT_MS = 150_000;

export interface ConversationConfig {
  maxTurns: number;
  timeoutMs: number;
  logLevel: string;
}

export const DEFAULT_CONVERSATION_CONFIG: ConversationConfig = {
  maxTurns: Number(process.env.MAX_CONVERSATION_TURNS) || 10,
  timeoutMs: Number(process.env.CONVERSATION_TIMEOUT_MS) || 300000, // 5 minutes
  logLevel: process.env.LOG_LEVEL || "info",
};
