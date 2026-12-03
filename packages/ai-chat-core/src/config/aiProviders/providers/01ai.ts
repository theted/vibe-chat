import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const ZEROONEAI: AIProvider = {
  name: "01.AI",
  models: {
    YI_1_5_34B: {
      id: "01-ai/yi-1.5-34b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    YI_CODER_9B: {
      id: "01-ai/yi-coder-9b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    YI_34B: {
      id: "01-ai/yi-34b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
