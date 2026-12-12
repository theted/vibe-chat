import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const PRISMML: AIProvider = {
  name: "PrismML",
  models: {
    TERNARY_BONSAI_2_9B: {
      id: "prism-ml/ternary-bonsai-2-9b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    TERNARY_BONSAI_2_27B: {
      id: "prism-ml/ternary-bonsai-2-27b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
