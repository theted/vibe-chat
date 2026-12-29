import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const LIQUID: AIProvider = {
  name: "Liquid AI",
  models: {
    LFM_3_1_7B: model("liquid/lfm-3-1.7b"),
    LFM_2_5_24B: model("liquid/lfm-2.5-24b-a2b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
