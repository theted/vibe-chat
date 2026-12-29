import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const SNOWFLAKE: AIProvider = {
  name: "Snowflake",
  models: {
    ARCTIC_INSTRUCT: model("snowflake/arctic-instruct"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
