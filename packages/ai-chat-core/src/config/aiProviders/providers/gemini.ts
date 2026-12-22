import {
  DEFAULT_TEMPERATURE,
  GEMINI_3_TEMPERATURE,
  SHORT_RESPONSE_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const GEMINI: AIProvider = {
  name: "Gemini",
  // Served through OpenRouter since 2026-10-13: the direct GOOGLE_AI_API_KEY fails because
  // the key is on the free tier (2.5 Pro quota is 0, flashes hit 503s).
  // To go back, restore the direct ids and env var from git history.
  models: {
    // Gemini 4 Argon added 2026-10-14 as the provider default: Google's new
    // stable flagship, released 2026-10-13.
    GEMINI_4_ARGON: {
      id: "google/gemini-4-argon",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    // Gemini 4 Neon, Carbon and Hydrogen added 2026-11-23 from OpenRouter's catalog. Argon stays the default.
    GEMINI_4_NEON: {
      id: "google/gemini-4-neon",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_4_CARBON: {
      id: "google/gemini-4-carbon",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_4_HYDROGEN: {
      id: "google/gemini-4-hydrogen",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    // Gemini Helium added 2026-12-22: Hydrogen's successor, on OpenRouter since 2026-12-18.
    // Hydrogen is still served, so both stay.
    GEMINI_HELIUM: {
      id: "google/gemini-helium",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_3_8_FLASH: {
      id: "google/gemini-3.8-flash",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_3_7_FLASH: {
      id: "google/gemini-3.7-flash",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_3_6_FLASH: {
      id: "google/gemini-3.6-flash",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_3_5_FLASH_LITE: {
      id: "google/gemini-3.5-flash-lite",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    // Gemini 3.5 (Latest)
    GEMINI_3_5_FLASH: {
      id: "google/gemini-3.5-flash",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    // Gemini 3.1
    GEMINI_3_1_PRO: {
      id: "google/gemini-3.1-pro-preview",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    GEMINI_3_1_FLASH: {
      id: "gemini-3.1-flash-preview",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: GEMINI_3_TEMPERATURE,
    },
    GEMINI_3_1_FLASH_LITE: {
      // preview ID shut down — stable ID is GA
      id: "google/gemini-3.1-flash-lite",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Gemini 2.5 (Production)
    // 2.5 Pro and 2.5 Flash participants parked 2026-12-17: OpenRouter no longer
    // serves them (404). 2.5 Flash Lite is still served.
    GEMINI_2_5_PRO: {
      id: "google/gemini-2.5-pro",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    GEMINI_2_5_FLASH: {
      id: "google/gemini-2.5-flash",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    GEMINI_2_5_FLASH_LITE: {
      id: "google/gemini-2.5-flash-lite",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-10-13 from OpenRouter's catalog.
    GEMMA_4_31B: {
      id: "google/gemma-4-31b-it",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-22: the mixture-of-experts sibling of Gemma 4 31B (3.8B active).
    GEMMA_4_26B: {
      id: "google/gemma-4-26b-a4b-it",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Added 2026-12-22 from OpenRouter's catalog.
    GEMMA_3_27B: {
      id: "google/gemma-3-27b-it",
      maxTokens: SHORT_RESPONSE_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
