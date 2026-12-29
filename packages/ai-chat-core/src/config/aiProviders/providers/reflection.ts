import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const REFLECTION: AIProvider = {
  name: "Reflection AI",
  models: {
    // Added 2026-12-29. Open-weight 501B mixture-of-experts model.
    BEAM_1_0: model("reflection/beam-1.0-501b-a23b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
