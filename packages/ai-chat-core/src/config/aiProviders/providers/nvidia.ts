import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// Accessed via OpenRouter API: https://openrouter.ai/api/v1

export const NVIDIA: AIProvider = {
  name: "NVIDIA",
  models: {
    NEMOTRON_3_ULTRA: model("nvidia/nemotron-3-ultra-550b-a55b"),
    // Added 2026-11-23 from OpenRouter's catalog.
    NEMOTRON_3_5_SUPER_VL: model("nvidia/nemotron-3.5-super-vl"),
    NEMOTRON_3_SUPER: model("nvidia/nemotron-3-super-120b-a12b"),
    NEMOTRON_3_5_LIGHTNING: model("nvidia/nemotron-3.5-lightning"),
    // Participant parked 2026-12-22: no provider serves it any more (404).
    NEMOTRON_3_NANO_30B_A3B: model("nvidia/nemotron-3-nano-30b-a3b"),
    NEMOTRON_3_NANO_30B_A3B_FREE: model("nvidia/nemotron-3-nano-30b-a3b:free"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
