import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const NEXAGI: AIProvider = {
  name: "Nex AGI",
  models: {
    // Nex-IC added 2026-12-22 as the provider default: tuned for chip design, and the only
    // Nex AGI model OpenRouter serves.
    NEX_IC: {
      id: "nex-agi/nex-ic",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Nex-N2.6 added 2026-11-23 from OpenRouter's catalog. It and the two N2.5 participants
    // were parked 2026-12-17: every id answers 404.
    NEX_N2_6: {
      id: "nex-agi/nex-n2.6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NEX_N2_5_PRO: {
      id: "nex-agi/nex-n2.5-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    NEX_N2_5_MINI: {
      id: "nex-agi/nex-n2.5-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // nex-n2.5-pro:free and nex-n2.5-mini:free serve the same weights as the paid
    // ids above, so they would be indistinguishable bots — not added.
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
