import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

export const KIMI: AIProvider = {
  name: "Kimi",
  // Served through OpenRouter since 2026-10-13: the direct KIMI_API_KEY fails because
  // every model answers "Not found the model or Permission denied".
  // To go back, restore the direct ids and env var from git history.
  models: {
    // Kimi K3.1 Pro added 2026-11-23 from OpenRouter's catalog as the new provider default.
    KIMI_K3_1_PRO: model("moonshotai/kimi-k3.1-pro"),
    // Kimi K3.2 Flash added 2026-12-29: the first Flash tier. K3.1 Pro stays the default.
    KIMI_K3_2_FLASH: model("moonshotai/kimi-k3.2-flash"),
    KIMI_K3: model("moonshotai/kimi-k3"),
    // Added 2026-10-13 from OpenRouter's catalog.
    KIMI_K2_7_CODE: model("moonshotai/kimi-k2.7-code"),
    // Kimi K2.6 (Latest - released April 20, 2026)
    KIMI_K2_6: model("moonshotai/kimi-k2.6"),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    KIMI_K2_6_THINKING: model("kimi-k2.6-thinking"),
    // Kimi K2.5
    KIMI_K2_5: model("moonshotai/kimi-k2.5"),
    // Kimi Latest
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    KIMI_LATEST: model("kimi-latest"),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    KIMI_THINKING_PREVIEW: model("kimi-thinking-preview"),
    // moonshot-v1-8k/32k/128k (legacy v1 series) — inactive, removed 2026-06-10
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
