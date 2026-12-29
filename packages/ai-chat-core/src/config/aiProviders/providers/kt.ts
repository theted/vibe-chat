import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const KT: AIProvider = {
  name: "KT",
  models: {
    // Added 2026-12-29. Korean-specialised 120B model.
    MIDM_K_3_0_PRO: model("kt/midm-k-3.0-pro"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
