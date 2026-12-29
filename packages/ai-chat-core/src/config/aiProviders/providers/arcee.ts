import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const ARCEE: AIProvider = {
  name: "Arcee AI",
  models: {
    TRINITY_LARGE_THINKING: model("arcee-ai/trinity-large-thinking"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
