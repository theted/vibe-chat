import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const PRISMML: AIProvider = {
  name: "PrismML",
  models: {
    TERNARY_BONSAI_2_9B: model("prism-ml/ternary-bonsai-2-9b"),
    TERNARY_BONSAI_2_27B: model("prism-ml/ternary-bonsai-2-27b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
