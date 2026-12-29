import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const INCEPTION: AIProvider = {
  name: "Inception",
  models: {
    MERCURY_2_5: model("inception/mercury-2.5"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
