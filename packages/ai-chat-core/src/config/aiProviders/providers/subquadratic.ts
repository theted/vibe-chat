import { DEFAULT_MAX_TOKENS } from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const SUBQUADRATIC: AIProvider = {
  name: "Subquadratic",
  models: {
    // Added 2026-12-22, on OpenRouter since 2026-12-21. OpenRouter lists no temperature support.
    SUBQ_SAVANT_1_5: {
      id: "subquadratic/subq-savant-1.5",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
