import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const DEEPSEEK: AIProvider = {
  name: "DeepSeek",
  models: {
    // `deepseek-flash` is DeepSeek's moving name for its newest Flash model
    // (V4.1 Flash as of 2026-09-10).
    DEEPSEEK_FLASH: {
      id: "deepseek-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participants parked 2026-09-11: DeepSeek serves both ids with V4.1 Flash
    // (deepseek-v4-flash now, deepseek-v4-pro from 2026-09-14), so they would
    // be indistinguishable from DEEPSEEK_FLASH.
    DEEPSEEK_V4_PRO: {
      id: "deepseek-v4-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    DEEPSEEK_V4_FLASH: {
      id: "deepseek-v4-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // deepseek-chat and deepseek-reasoner discontinued 2026-07-24 — removed 2026-09-11
  },
  apiKeyEnvVar: "DEEPSEEK_API_KEY",
};
