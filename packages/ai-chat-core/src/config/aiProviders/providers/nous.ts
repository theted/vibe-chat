import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const NOUS: AIProvider = {
  name: "Nous Research",
  models: {
    // Participant parked 2026-12-22: no provider serves it any more (404), which
    // leaves Nous Research without an active model.
    HERMES_4_405B: model("nousresearch/hermes-4-405b"),
    HERMES_3_405B: model("nousresearch/hermes-3-llama-3.1-405b"),
    HERMES_4_70B: model("nousresearch/hermes-4-70b"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
