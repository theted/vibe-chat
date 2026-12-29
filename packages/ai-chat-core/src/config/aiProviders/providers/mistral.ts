import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const MISTRAL: AIProvider = {
  name: "Mistral",
  // Served through OpenRouter since 2026-10-13: the direct MISTRAL_API_KEY fails because
  // the key's tier rejects Large ("not available in your subscription tier") and rate-limits the rest.
  // To go back, restore the direct ids and env var from git history.
  models: {
    // Flagship models
    // Mistral Large 4 (v26.10) added 2026-10-07 as the provider default. Mistral dropped the
    // date-stamped naming here; `mistral-large-4-0` is the id its model docs list.
    MISTRAL_LARGE_4: {
      id: "mistralai/mistral-large-4-0",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Mistral 5 Flash and Nano added 2026-12-22, on OpenRouter since 2026-12-17. Large 4 stays
    // the default. OpenRouter lists no temperature support for either, so none is declared.
    MISTRAL_5_FLASH: {
      id: "mistralai/mistral-5-flash",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    MISTRAL_5_NANO: {
      id: "mistralai/mistral-5-nano",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    MISTRAL_LARGE: {
      id: "mistralai/mistral-large-2512",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-10-13 from OpenRouter's catalog.
    MISTRAL_MEDIUM_3_5: {
      id: "mistralai/mistral-medium-3-5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-12-17: Medium 3.1 left OpenRouter (404); Medium 3.5 replaces it.
    MISTRAL_MEDIUM: {
      id: "mistralai/mistral-medium-3.1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MISTRAL_SMALL: {
      id: "mistralai/mistral-small-2603",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Reasoning models (Magistral)
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    MAGISTRAL_MEDIUM: {
      id: "magistral-medium-2509",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    MAGISTRAL_SMALL: {
      id: "magistral-small-2509",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Coding models
    // Participant parked 2026-12-29: OpenRouter retires codestral-2508 on 2026-12-31.
    CODESTRAL: {
      id: "mistralai/codestral-2508",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Participant parked 2026-12-17: OpenRouter answers 404 for devstral-2512.
    DEVSTRAL: {
      id: "mistralai/devstral-2512",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    DEVSTRAL_SMALL: {
      id: "devstral-small-2512",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Compact models
    MINISTRAL_14B: {
      id: "mistralai/ministral-14b-2512",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    MINISTRAL_8B: {
      id: "mistralai/ministral-8b-2512",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-22: the smallest of the Ministral 3 family, next to 14B and 8B.
    MINISTRAL_3B: {
      id: "mistralai/ministral-3b-2512",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
