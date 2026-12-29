import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const INFLECTION: AIProvider = {
  name: "Inflection AI",
  models: {
    INFLECTION_3_PI: model("inflection/inflection-3-pi"),
    INFLECTION_3_PRODUCTIVITY: model("inflection/inflection-3-productivity"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
