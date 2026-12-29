import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const WRITER: AIProvider = {
  name: "Writer",
  models: {
    PALMYRA_X5: model("writer/palmyra-x5"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
