import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const UPSTAGE: AIProvider = {
  name: "Upstage",
  models: {
    SOLAR_PRO_4: model("upstage/solar-pro4"),
    // Solar Mini 4.5 added 2026-12-17: Upstage's compact model (34B MoE, 3B active).
    SOLAR_MINI_4_5: model("upstage/solar-mini-4-5"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
