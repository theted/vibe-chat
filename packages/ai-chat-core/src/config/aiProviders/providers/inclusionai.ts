import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const INCLUSIONAI: AIProvider = {
  name: "InclusionAI",
  models: {
    // Listed first so it is the default since 2026-12-29, when 3.2 Flash was parked.
    LING_3_2_AIR: {
      id: "inclusionai/ling-3.2-air",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-12-29: OpenRouter retires it on 2027-01-04.
    LING_3_2_FLASH: {
      id: "inclusionai/ling-3.2-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Released 2026-10-02.
    LING_3_1_FLASH: {
      id: "inclusionai/ling-3.1-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-12-17: OpenRouter no longer serves it (404).
    LING_3_0_FLASH_VL: {
      id: "inclusionai/ling-3.0-flash-vl",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-12-29: OpenRouter no longer serves it (404).
    LING_3_0_FLASH: {
      id: "inclusionai/ling-3.0-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // ling-3.0-flash-fin (finance) and ling-3.0-flash-sante (health) are
    // domain-tuned siblings — narrow for open chat, so they are not added.
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
