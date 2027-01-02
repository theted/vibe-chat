import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

export const GROK: AIProvider = {
  name: "Grok",
  models: {
    // Beta since 2026-12-31, open only to selected enterprise teams: ours gets
    // 404 "does not exist or your team does not have access" (2027-01-02).
    // xAI documents it on the Responses API only
    GROK_5_BETA: model("grok-5-beta", {
      temperature: 0.95,
      useResponsesApi: true,
    }),
    GROK_4_7: model("grok-4.7", { temperature: 0.95 }),
    GROK_4_6: model("grok-4.6", { temperature: 0.95 }),
    GROK_4_5: model("grok-4.5", { temperature: 0.95 }),
    // Grok 4.3 (Latest flagship - deprecated Grok 3/4/4.1 models redirect here since May 15, 2026)
    GROK_4_3: model("grok-4.3", { temperature: 0.9 }),
    // Grok 4.20
    GROK_4_20: model("grok-4.20-0309-non-reasoning", { temperature: 0.95 }),
    GROK_4_20_REASONING: model("grok-4.20-0309-reasoning", {
      temperature: 0.85,
    }),
    // xAI rejects multi-agent on chat completions ("Multi Agent requests are
    // not allowed on chat completions"); its Responses API serves it
    GROK_4_20_MULTI_AGENT: model("grok-4.20-multi-agent-0309", {
      temperature: 0.9,
      useResponsesApi: true,
    }),
    // grok-4-0709 (deprecated May 15, 2026, redirects to grok-4.3), grok-4-fast-*,
    // grok-4-heavy, grok-4-1-fast-*, grok-3, grok-3-mini, grok-code-fast-1
    // — all inactive, removed 2026-06-10
  },
  apiKeyEnvVar: "GROK_API_KEY",
};
