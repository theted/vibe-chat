import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const AMAZON: AIProvider = {
  name: "Amazon",
  models: {
    ERGO_1_0: model("amazon/ergo-1.0"),
    NOVA_PREMIER_V1: model("amazon/nova-premier-v1"),
    NOVA_2_LITE_V1: model("amazon/nova-2-lite-v1"),
    NOVA_PRO_V1: model("amazon/nova-pro-v1"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
