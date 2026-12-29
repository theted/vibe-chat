import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const RICURSIVE: AIProvider = {
  name: "Ricursive",
  models: {
    // Added 2026-12-29.
    RIPPLE_65B_PREVIEW: model("ricursiveai/ripple-65b-preview"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
