import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const SUBQUADRATIC: AIProvider = {
  name: "Subquadratic",
  models: {
    // Added 2026-12-22, on OpenRouter since 2026-12-21. OpenRouter lists no temperature support.
    SUBQ_SAVANT_1_5: model("subquadratic/subq-savant-1.5", {
      temperature: null,
    }),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
