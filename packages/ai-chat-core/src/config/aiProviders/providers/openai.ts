import {
  DEFAULT_MAX_TOKENS,
  DEFAULT_TEMPERATURE,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const OPENAI: AIProvider = {
  name: "OpenAI",
  models: {
    // GPT-6.3 Astra (added 2026-12-12) supersedes GPT-6.2 Astra at the same tier, so the 6.2 participant is parked.
    // Same Responses API route and fixed temperature as GPT-6.2 Astra: chat completions
    // rejects max_tokens for this model (400, seen in the 2026-12-12 health check).
    GPT6_3_ASTRA: {
      id: "gpt-6.3-astra",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    // GPT-6.2 Astra / Sol and GPT-6.1 Terra added 2026-11-23 (OpenAI flagship list). They supersede
    // GPT-6 Astra, GPT-6.1 Sol and GPT-5.6 Terra at the same or lower price, so those participants are parked.
    GPT6_2_ASTRA: {
      id: "gpt-6.2-astra",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT6_2_SOL: {
      id: "gpt-6.2-sol",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT6_1_TERRA: {
      id: "gpt-6.1-terra",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT6_ASTRA: {
      id: "gpt-6-astra",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    // GPT-6.1 Sol (released 2026-09-29) upgrades GPT-6 Sol at the same $2/$10 price, so the
    // GPT-6 Sol participant is parked inactive — see participants.ts. gpt-6.1-sol-pro exists
    // only on OpenRouter (on OpenAI's API "pro" is a reasoning mode), so it is not added.
    GPT6_1_SOL: {
      id: "gpt-6.1-sol",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT6_SOL: {
      id: "gpt-6-sol",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT6_LUNA: {
      id: "gpt-6-luna",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    // GPT-5.6 Sol and Luna are superseded by the GPT-6 pair above (same tiers at half the
    // price), so their participants are parked inactive — see participants.ts. The model
    // entries stay because the ids still serve. There is no GPT-6 Terra, so GPT-5.6 Terra
    // remains OpenAI's mid tier in the room.
    GPT5_6_SOL: {
      id: "gpt-5.6-sol",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT5_6_TERRA: {
      id: "gpt-5.6-terra",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT5_6_LUNA: {
      id: "gpt-5.6-luna",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    // GPT-5.6 family (Sol / Terra / Luna) went GA after its 2026-06-26 preview; ids verified
    // against OpenAI's model catalog 2026-09-23. gpt-5.6-cyber is GA too but is a
    // vulnerability-research model, not a chat participant, so it is not added.
    // GPT-5.5 (current flagship; gpt-5.5-instant powers chat-latest)
    GPT5_5: {
      id: "gpt-5.5",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT5_5_PRO: {
      id: "gpt-5.5-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    // GPT-5.2 (flagship + efficiency tiers)
    GPT5_2: {
      id: "gpt-5.2",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    GPT5_2_PRO: {
      id: "gpt-5.2-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
      useResponsesApi: true,
    },
    // gpt-5-mini and gpt-5-nano are reasoning models and reject any temperature
    GPT5_MINI: {
      id: "gpt-5-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      useResponsesApi: true,
    },
    GPT5_NANO: {
      id: "gpt-5-nano",
      maxTokens: DEFAULT_MAX_TOKENS,
      useResponsesApi: true,
    },
    // gpt-5 and gpt-5.1 (superseded by GPT-5.5/5.2 family) — inactive, removed 2026-06-10
    // GPT-4o family
    GPT4O: {
      id: "gpt-4o",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
    },
    GPT4O_MINI: {
      id: "gpt-4o-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: 1,
    },
    // GPT-4.1 family
    GPT4_1: {
      id: "gpt-4.1",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    GPT4_1_MINI: {
      id: "gpt-4.1-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    GPT4_1_NANO: {
      id: "gpt-4.1-nano",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // Reasoning models
    O3: {
      id: "o3",
      maxTokens: DEFAULT_MAX_TOKENS,
      useResponsesApi: true,
    },
    O3_PRO: {
      id: "o3-pro",
      maxTokens: DEFAULT_MAX_TOKENS,
      useResponsesApi: true,
    },
    O4_MINI: {
      id: "o4-mini",
      maxTokens: DEFAULT_MAX_TOKENS,
      useResponsesApi: true,
    },
    // gpt-3.5-turbo (legacy) — inactive, removed 2026-06-10
    // Shutdowns (OpenAI deprecations page, checked 2026-11-23): o4-mini and gpt-4.1-nano ended
    // Oct 23, 2026; o3, o3-pro, gpt-5-mini and gpt-5-nano end Dec 11, 2026. Their participants
    // are parked. gpt-4o / gpt-4.1 dated snapshots end Jan 14, 2027; re-check the bare aliases then.
  },
  apiKeyEnvVar: "OPENAI_API_KEY",
};
