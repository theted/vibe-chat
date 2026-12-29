import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const ZEROONEAI: AIProvider = {
  name: "01.AI",
  models: {
    YI_1_5_34B: model("01-ai/yi-1.5-34b"),
    YI_CODER_9B: model("01-ai/yi-coder-9b"),
    YI_34B: model("01-ai/yi-34b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
