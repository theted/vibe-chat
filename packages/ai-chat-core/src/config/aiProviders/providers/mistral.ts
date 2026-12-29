import { model } from "@/config/aiProviders/model.js";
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
    MISTRAL_LARGE_4: model("mistralai/mistral-large-4-0"),
    // Mistral 5 Flash and Nano added 2026-12-22, on OpenRouter since 2026-12-17. Large 4 stays
    // the default. OpenRouter lists no temperature support for either, so none is declared.
    MISTRAL_5_FLASH: model("mistralai/mistral-5-flash", { temperature: null }),
    MISTRAL_5_NANO: model("mistralai/mistral-5-nano", { temperature: null }),
    MISTRAL_LARGE: model("mistralai/mistral-large-2512"),
    // Added 2026-10-13 from OpenRouter's catalog.
    MISTRAL_MEDIUM_3_5: model("mistralai/mistral-medium-3-5"),
    // Participant parked 2026-12-17: Medium 3.1 left OpenRouter (404); Medium 3.5 replaces it.
    MISTRAL_MEDIUM: model("mistralai/mistral-medium-3.1"),
    MISTRAL_SMALL: model("mistralai/mistral-small-2603"),
    // Reasoning models (Magistral)
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    MAGISTRAL_MEDIUM: model("magistral-medium-2509"),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    MAGISTRAL_SMALL: model("magistral-small-2509"),
    // Coding models
    // Participant parked 2026-12-29: OpenRouter retires codestral-2508 on 2026-12-31.
    CODESTRAL: model("mistralai/codestral-2508"),
    // Participant parked 2026-12-17: OpenRouter answers 404 for devstral-2512.
    DEVSTRAL: model("mistralai/devstral-2512"),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    DEVSTRAL_SMALL: model("devstral-small-2512"),
    // Compact models
    MINISTRAL_14B: model("mistralai/ministral-14b-2512"),
    MINISTRAL_8B: model("mistralai/ministral-8b-2512"),
    // Added 2026-12-22: the smallest of the Ministral 3 family, next to 14B and 8B.
    MINISTRAL_3B: model("mistralai/ministral-3b-2512"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
