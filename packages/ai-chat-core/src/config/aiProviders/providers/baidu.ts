import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const BAIDU: AIProvider = {
  name: "Baidu",
  models: {
    ERNIE_5_5_FLASH_PREVIEW: {
      id: "baidu/ernie-5.5-flash-preview",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // ERNIE-Light-DT-1.0 added 2026-12-17 from OpenRouter's catalog (listed 2026-11-10).
    ERNIE_LIGHT_DT_1_0: {
      id: "baidu/ernie-light-dt-1.0-intl",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    ERNIE_4_5_VL_424B_A47B: {
      id: "baidu/ernie-4.5-vl-424b-a47b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
