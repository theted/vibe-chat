import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const MINIMAX: AIProvider = {
  name: "MiniMax",
  models: {
    MINIMAX_M4: {
      id: "minimax/minimax-m4",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // M3.1 Flash added 2026-11-23 from OpenRouter's catalog. A fast tier, so M3 stays the default.
    MINIMAX_M3_1_FLASH: {
      id: "minimax/minimax-m3.1-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MINIMAX_M3: {
      id: "minimax/minimax-m3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MINIMAX_M2_7: {
      id: "minimax/minimax-m2.7",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // M2.5 added 2026-12-22: an older open-weight model OpenRouter still serves.
    MINIMAX_M2_5: {
      id: "minimax/minimax-m2.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MINIMAX_M2_1: {
      id: "minimax/minimax-m2.1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MINIMAX_M2: {
      id: "minimax/minimax-m2",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MINIMAX_M1: {
      id: "minimax/minimax-m1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
