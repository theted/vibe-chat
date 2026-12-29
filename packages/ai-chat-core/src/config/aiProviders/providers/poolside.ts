import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const POOLSIDE: AIProvider = {
  name: "Poolside",
  models: {
    LAGUNA_S_2_1: model("poolside/laguna-s-2.1"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
