import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const THINKING_MACHINES: AIProvider = {
  name: "Thinking Machines",
  models: {
    // Participant parked 2026-12-29: OpenRouter no longer serves it (404). Inkling 2 Small replaces it.
    INKLING_SMALL: model("thinkingmachines/inkling-small"),
    // Inkling 2 Small and Mini added 2026-11-23 from OpenRouter's catalog. No full-size Inkling 2
    // yet, so the original Inkling stays the default.
    INKLING_2_SMALL: model("thinkingmachines/inkling-2-small"),
    INKLING_2_MINI: model("thinkingmachines/inkling-2-mini"),
    INKLING: model("thinkingmachines/inkling"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
