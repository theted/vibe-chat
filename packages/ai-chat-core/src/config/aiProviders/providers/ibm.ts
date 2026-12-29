import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const IBM: AIProvider = {
  name: "IBM",
  models: {
    GRANITE_4_2_8B: model("ibm-granite/granite-4.2-8b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
