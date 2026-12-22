import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const PRIME_INTELLECT: AIProvider = {
  name: "Prime Intellect",
  models: {
    // Added 2026-12-22, on OpenRouter since 2026-12-19. The :free variant serves the same weights.
    INTELLECT_4: {
      id: "prime-intellect/intellect-4",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
