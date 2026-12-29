import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const MEITUAN: AIProvider = {
  name: "Meituan",
  models: {
    LONGCAT_2_0: model("meituan/longcat-2.0"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
