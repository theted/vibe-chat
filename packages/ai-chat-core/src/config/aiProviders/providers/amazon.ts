import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const AMAZON: AIProvider = {
  name: "Amazon",
  models: {
    ERGO_1_0: {
      id: "amazon/ergo-1.0",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NOVA_PREMIER_V1: {
      id: "amazon/nova-premier-v1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NOVA_2_LITE_V1: {
      id: "amazon/nova-2-lite-v1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NOVA_PRO_V1: {
      id: "amazon/nova-pro-v1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
