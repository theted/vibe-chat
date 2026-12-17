import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const TENCENT: AIProvider = {
  name: "Tencent",
  models: {
    // Hy4 and Hy4 Flash added 2026-11-23 from OpenRouter's catalog.
    HY4: {
      id: "tencent/hy4",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    HY4_FLASH: {
      id: "tencent/hy4-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-12-17: OpenRouter no longer serves it (404). Hy4 replaces it.
    HY3: {
      id: "tencent/hy3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
