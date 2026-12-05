import { DEFAULT_MAX_TOKENS } from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const GROK: AIProvider = {
  name: "Grok",
  models: {
    GROK_4_7: {
      id: "grok-4.7",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.95,
    },
    GROK_4_6: {
      id: "grok-4.6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.95,
    },
    GROK_4_5: {
      id: "grok-4.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.95,
    },
    // Grok 4.3 (Latest flagship - deprecated Grok 3/4/4.1 models redirect here since May 15, 2026)
    GROK_4_3: {
      id: "grok-4.3",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.9,
    },
    // Grok 4.20
    GROK_4_20: {
      id: "grok-4.20-0309-non-reasoning",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.95,
    },
    GROK_4_20_REASONING: {
      id: "grok-4.20-0309-reasoning",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.85,
    },
    GROK_4_20_MULTI_AGENT: {
      id: "grok-4.20-multi-agent-0309",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 0.9,
      // xAI rejects multi-agent on chat completions ("Multi Agent requests are
      // not allowed on chat completions"); its Responses API serves it
      useResponsesApi: true,
    },
    // grok-4-0709 (deprecated May 15, 2026, redirects to grok-4.3), grok-4-fast-*,
    // grok-4-heavy, grok-4-1-fast-*, grok-3, grok-3-mini, grok-code-fast-1
    // — all inactive, removed 2026-06-10
  },
  apiKeyEnvVar: "GROK_API_KEY",
};
