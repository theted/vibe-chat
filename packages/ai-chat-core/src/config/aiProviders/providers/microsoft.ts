import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const MICROSOFT: AIProvider = {
  name: "Microsoft AI",
  models: {
    // Participant parked 2026-12-29: OpenRouter retires it on 2026-12-31. No Microsoft model is left.
    PHI_4: model("microsoft/phi-4"),
    WIZARDLM_2_8X22B: model("microsoft/wizardlm-2-8x22b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
