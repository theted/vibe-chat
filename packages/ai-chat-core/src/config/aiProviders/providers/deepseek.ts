import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const DEEPSEEK: AIProvider = {
  name: "DeepSeek",
  models: {
    // `deepseek-flash` is DeepSeek's moving name for its newest Flash model
    // (V4.1-Flash-1214 as of 2026-12-14).
    DEEPSEEK_FLASH: {
      id: "deepseek-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Reactivated 2026-12-17: DeepSeek kept V4 Pro on the API after 2026-09-14
    // instead of routing it to Flash. /models lists it as DeepSeek-V4-Pro.
    DEEPSEEK_V4_PRO: {
      id: "deepseek-v4-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-09-11: a legacy name DeepSeek serves with V4.1
    // Flash, so it would be indistinguishable from DEEPSEEK_FLASH.
    DEEPSEEK_V4_FLASH: {
      id: "deepseek-v4-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // deepseek-chat and deepseek-reasoner discontinued 2026-07-24 — removed 2026-09-11
  },
  apiKeyEnvVar: "DEEPSEEK_API_KEY",
};
