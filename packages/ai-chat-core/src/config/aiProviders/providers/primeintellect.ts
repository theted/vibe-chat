import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const PRIME_INTELLECT: AIProvider = {
  name: "Prime Intellect",
  models: {
    // Added 2026-12-22, on OpenRouter since 2026-12-19. The :free variant serves the same weights.
    INTELLECT_4: model("prime-intellect/intellect-4"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
