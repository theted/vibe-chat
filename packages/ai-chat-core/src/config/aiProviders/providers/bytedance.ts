import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const BYTEDANCE: AIProvider = {
  name: "ByteDance",
  models: {
    SEED_2_1_TURBO: {
      id: "bytedance-seed/seed-2-1-turbo",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SEED_2_0_LITE: {
      id: "bytedance-seed/seed-2.0-lite",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SEED_2_0_MINI: {
      id: "bytedance-seed/seed-2.0-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SEED_1_6_FLASH: {
      id: "bytedance-seed/seed-1.6-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    SEED_1_6: {
      id: "bytedance-seed/seed-1.6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
