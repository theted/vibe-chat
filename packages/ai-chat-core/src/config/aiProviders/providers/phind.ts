import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const PHIND: AIProvider = {
  name: "Phind",
  models: {
    CODELLAMA_34B_V2: model("phind/phind-codellama-34b-v2"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
