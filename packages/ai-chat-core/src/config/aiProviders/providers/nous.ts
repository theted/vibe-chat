import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const NOUS: AIProvider = {
  name: "Nous Research",
  models: {
    HERMES_4_405B: {
      // Participant parked 2026-12-22: no provider serves it any more (404), which
      // leaves Nous Research without an active model.
      id: "nousresearch/hermes-4-405b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    HERMES_3_405B: {
      id: "nousresearch/hermes-3-llama-3.1-405b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    HERMES_4_70B: {
      id: "nousresearch/hermes-4-70b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
