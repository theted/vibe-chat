import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const UPSTAGE: AIProvider = {
  name: "Upstage",
  models: {
    SOLAR_PRO_4: {
      id: "upstage/solar-pro4",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Solar Mini 4.5 added 2026-12-17: Upstage's compact model (34B MoE, 3B active).
    SOLAR_MINI_4_5: {
      id: "upstage/solar-mini-4-5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
