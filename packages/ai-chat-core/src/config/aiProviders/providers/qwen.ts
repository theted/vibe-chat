import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

export const QWEN: AIProvider = {
  name: "Qwen",
  // Served through OpenRouter since 2026-10-13: the direct QWEN_API_KEY fails because
  // the US-region key's workspace has no model access (403 "Model access denied").
  // To go back, restore the direct ids and env var from git history.
  models: {
    QWEN3_8_MAX_PRIME: model("qwen/qwen3.8-max-prime"),
    QWEN4_35B_A3B: model("qwen/qwen4-35b-a3b"),
    // Qwen4 Max added 2026-11-23 from OpenRouter's catalog as the new provider default.
    QWEN4_MAX: model("qwen/qwen4-max"),
    QWEN3_8_MAX: model("qwen/qwen3.8-max-0902"),
    // Added 2026-10-13 from OpenRouter's catalog.
    QWEN3_8_2_4T: model("qwen/qwen3.8-2.4t-a95b"),
    QWEN3_8_27B: model("qwen/qwen3.8-27b"),
    QWEN3_7_MAX: model("qwen/qwen3.7-max"),
    QWEN3_7_PLUS: model("qwen/qwen3.7-plus"),
    QWEN3_7_FLASH: model("qwen/qwen3.7-flash"),
    QWEN3_8_FLASH: model("qwen/qwen3.8-flash"),
    // Added 2026-12-17: the open-weight model the hosted Qwen3.8 Flash is built on,
    // on OpenRouter since 2026-12-15. Participant parked 2026-12-22: no provider serves it any more (404).
    QWEN3_8_FLASH_NEXT: model("qwen/qwen3.8-flash-next"),
    QWEN3_8_OMNI_FLASH: model("qwen/qwen3.8-omni-flash"),
    QWEN3_6_FLASH: model("qwen/qwen3.6-flash"),
    // Qwen3.6 (Latest - released April 20, 2026)
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN3_6_MAX_PREVIEW: model("qwen3.6-max-preview"),
    // Qwen3 (Production)
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN3_MAX: model("qwen3-max"),
    // Qwen3 Next added 2026-12-22 from OpenRouter's catalog: open-weight, the non-thinking variant.
    QWEN3_NEXT_80B: model("qwen/qwen3-next-80b-a3b-instruct"),
    QWEN3_235B: model("qwen/qwen3-235b-a22b-2507"),
    QWEN3_CODER_PLUS: model("qwen/qwen3-coder"),
    QWEN3_CODER_FLASH: model("qwen/qwen3-coder-flash"),
    // Added 2026-12-22: open-weight coding model (80B MoE, 3B active), unlike the hosted
    // Coder Plus and Coder Flash.
    QWEN3_CODER_NEXT: model("qwen/qwen3-coder-next"),
    // Qwen (Production)
    // qwen-max (superseded by qwen3-max) — inactive, removed 2026-06-10
    QWEN_PLUS: model("qwen/qwen-plus"),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN_TURBO: model("qwen-turbo-latest"),
    // Parked 2026-10-13: not on OpenRouter, so this keeps its direct-API id.
    QWEN_FLASH: model("qwen-flash"),
  },
  apiKeyEnvVar: "OPENROUTER_API_KEY",
};
