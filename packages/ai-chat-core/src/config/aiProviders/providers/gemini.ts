import {
  GEMINI_3_TEMPERATURE,
  SHORT_RESPONSE_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

const SHORT_REPLY = { maxTokens: SHORT_RESPONSE_MAX_TOKENS };
const GEMINI_3 = { ...SHORT_REPLY, temperature: GEMINI_3_TEMPERATURE };

export const GEMINI: AIProvider = {
  name: "Gemini",
  // Served through OpenRouter since 2026-10-13: the direct GOOGLE_AI_API_KEY fails because
  // the key is on the free tier (2.5 Pro quota is 0, flashes hit 503s).
  // To go back, restore the direct ids and env var from git history.
  models: {
    // Gemini 4 Argon added 2026-10-14 as the provider default: Google's new
    // stable flagship, released 2026-10-13.
    GEMINI_4_ARGON: model("google/gemini-4-argon", GEMINI_3),
    // Gemini 4 Neon, Carbon and Hydrogen added 2026-11-23 from OpenRouter's catalog. Argon stays the default.
    GEMINI_4_NEON: model("google/gemini-4-neon", GEMINI_3),
    GEMINI_4_CARBON: model("google/gemini-4-carbon", GEMINI_3),
    GEMINI_4_HYDROGEN: model("google/gemini-4-hydrogen", GEMINI_3),
    // Gemini Helium added 2026-12-22: Hydrogen's successor, on OpenRouter since 2026-12-18.
    // Hydrogen is still served, so both stay.
    GEMINI_HELIUM: model("google/gemini-helium", GEMINI_3),
    GEMINI_3_8_FLASH: model("google/gemini-3.8-flash", GEMINI_3),
    GEMINI_3_7_FLASH: model("google/gemini-3.7-flash", GEMINI_3),
    GEMINI_3_6_FLASH: model("google/gemini-3.6-flash", GEMINI_3),
    GEMINI_3_5_FLASH_LITE: model("google/gemini-3.5-flash-lite", GEMINI_3),
    // Gemini 3.5 (Latest)
    GEMINI_3_5_FLASH: model("google/gemini-3.5-flash", GEMINI_3),
    // Gemini 3.1
    GEMINI_3_1_PRO: model("google/gemini-3.1-pro-preview", GEMINI_3),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    GEMINI_3_1_FLASH: model("gemini-3.1-flash-preview", GEMINI_3),
    // preview ID shut down — stable ID is GA
    GEMINI_3_1_FLASH_LITE: model("google/gemini-3.1-flash-lite", SHORT_REPLY),
    // Gemini 2.5 (Production)
    // 2.5 Pro and 2.5 Flash participants parked 2026-12-17: OpenRouter no longer
    // serves them (404). 2.5 Flash Lite is still served.
    GEMINI_2_5_PRO: model("google/gemini-2.5-pro", SHORT_REPLY),
    GEMINI_2_5_FLASH: model("google/gemini-2.5-flash", SHORT_REPLY),
    GEMINI_2_5_FLASH_LITE: model("google/gemini-2.5-flash-lite", SHORT_REPLY),
    // Added 2026-10-13 from OpenRouter's catalog.
    GEMMA_4_31B: model("google/gemma-4-31b-it", SHORT_REPLY),
    // Added 2026-12-22: the mixture-of-experts sibling of Gemma 4 31B (3.8B active).
    GEMMA_4_26B: model("google/gemma-4-26b-a4b-it", SHORT_REPLY),
    // Added 2026-12-22 from OpenRouter's catalog.
    GEMMA_3_27B: model("google/gemma-3-27b-it", SHORT_REPLY),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
