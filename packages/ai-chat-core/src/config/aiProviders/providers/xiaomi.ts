import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const XIAOMI: AIProvider = {
  name: "Xiaomi",
  models: {
    MIMO_V2_6_PRO: {
      id: "xiaomi/mimo-v2.6-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MIMO_V2_6_FLASH: {
      id: "xiaomi/mimo-v2.6-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-17: an updated V2.6 Flash checkpoint (multi-teacher distillation),
    // served alongside the original.
    MIMO_V2_6_FLASH_MOPD: {
      id: "xiaomi/mimo-v2.6-flash-mopd",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // xiaomi/mimo-v2.6-pro-ultraspeed serves the same checkpoint as MIMO_V2_6_PRO, just
    // faster — it would be an indistinguishable bot in the room, so it is not added.
    // Both V2.5 participants parked 2026-12-17: OpenRouter no longer serves them (404).
    MIMO_V2_5_PRO: {
      id: "xiaomi/mimo-v2.5-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MIMO_V2_5: {
      id: "xiaomi/mimo-v2.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
