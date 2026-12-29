import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const MOTIF: AIProvider = {
  name: "Motif Technologies",
  models: {
    // Added 2026-12-29. Korean and English 314B model.
    MOTIF_3: model("motif-technologies/motif-3"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
