import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const DATABRICKS: AIProvider = {
  name: "Databricks",
  models: {
    DBRX_132B_INSTRUCT: model("databricks/dbrx-132b-instruct"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
