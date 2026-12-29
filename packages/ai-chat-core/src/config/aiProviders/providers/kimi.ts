import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const KIMI: AIProvider = {
  name: "Kimi",
  // Served through OpenRouter since 2026-10-13: the direct KIMI_API_KEY fails because
  // every model answers "Not found the model or Permission denied".
  // To go back, restore the direct ids and env var from git history.
  models: {
    // Kimi K3.1 Pro added 2026-11-23 from OpenRouter's catalog as the new provider default.
    KIMI_K3_1_PRO: {
      id: "moonshotai/kimi-k3.1-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Kimi K3.2 Flash added 2026-12-29: the first Flash tier. K3.1 Pro stays the default.
    KIMI_K3_2_FLASH: {
      id: "moonshotai/kimi-k3.2-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    KIMI_K3: {
      id: "moonshotai/kimi-k3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-10-13 from OpenRouter's catalog.
    KIMI_K2_7_CODE: {
      id: "moonshotai/kimi-k2.7-code",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Kimi K2.6 (Latest - released April 20, 2026)
    KIMI_K2_6: {
      id: "moonshotai/kimi-k2.6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    KIMI_K2_6_THINKING: {
      id: "kimi-k2.6-thinking",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Kimi K2.5
    KIMI_K2_5: {
      id: "moonshotai/kimi-k2.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Kimi Latest
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    KIMI_LATEST: {
      id: "kimi-latest",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    KIMI_THINKING_PREVIEW: {
      id: "kimi-thinking-preview",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // moonshot-v1-8k/32k/128k (legacy v1 series) — inactive, removed 2026-06-10
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
