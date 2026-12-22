import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const QWEN: AIProvider = {
  name: "Qwen",
  // Served through OpenRouter since 2026-10-13: the direct QWEN_API_KEY fails because
  // the US-region key's workspace has no model access (403 "Model access denied").
  // To go back, restore the direct ids and env var from git history.
  models: {
    QWEN3_8_MAX_PRIME: {
      id: "qwen/qwen3.8-max-prime",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN4_35B_A3B: {
      id: "qwen/qwen4-35b-a3b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Qwen4 Max added 2026-11-23 from OpenRouter's catalog as the new provider default.
    QWEN4_MAX: {
      id: "qwen/qwen4-max",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_8_MAX: {
      id: "qwen/qwen3.8-max-0902",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-10-13 from OpenRouter's catalog.
    QWEN3_8_2_4T: {
      id: "qwen/qwen3.8-2.4t-a95b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_8_27B: {
      id: "qwen/qwen3.8-27b",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_7_MAX: {
      id: "qwen/qwen3.7-max",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_7_PLUS: {
      id: "qwen/qwen3.7-plus",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_7_FLASH: {
      id: "qwen/qwen3.7-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_8_FLASH: {
      id: "qwen/qwen3.8-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-17: the open-weight model the hosted Qwen3.8 Flash is built on,
    // on OpenRouter since 2026-12-15. Participant parked 2026-12-22: no provider serves it any more (404).
    QWEN3_8_FLASH_NEXT: {
      id: "qwen/qwen3.8-flash-next",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_8_OMNI_FLASH: {
      id: "qwen/qwen3.8-omni-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_6_FLASH: {
      id: "qwen/qwen3.6-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Qwen3.6 (Latest - released April 20, 2026)
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN3_6_MAX_PREVIEW: {
      id: "qwen3.6-max-preview",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Qwen3 (Production)
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN3_MAX: {
      id: "qwen3-max",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Qwen3 Next added 2026-12-22 from OpenRouter's catalog: open-weight, the non-thinking variant.
    QWEN3_NEXT_80B: {
      id: "qwen/qwen3-next-80b-a3b-instruct",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_235B: {
      id: "qwen/qwen3-235b-a22b-2507",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_CODER_PLUS: {
      id: "qwen/qwen3-coder",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    QWEN3_CODER_FLASH: {
      id: "qwen/qwen3-coder-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-22: open-weight coding model (80B MoE, 3B active), unlike the hosted
    // Coder Plus and Coder Flash.
    QWEN3_CODER_NEXT: {
      id: "qwen/qwen3-coder-next",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Qwen (Production)
    // qwen-max (superseded by qwen3-max) — inactive, removed 2026-06-10
    QWEN_PLUS: {
      id: "qwen/qwen-plus",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN_TURBO: {
      id: "qwen-turbo-latest",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN_FLASH: {
      id: "qwen-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
