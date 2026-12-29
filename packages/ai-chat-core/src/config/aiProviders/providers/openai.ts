import { model } from "@/config/aiProviders/model.js";
import type { AIProvider } from "@/types/index.js";

// These ids are served by the Responses API route, at a fixed temperature
const RESPONSES_API = { temperature: 1, useResponsesApi: true };

export const OPENAI: AIProvider = {
  name: "OpenAI",
  models: {
    // GPT-6.3 Astra (added 2026-12-12) supersedes GPT-6.2 Astra at the same tier, so the 6.2 participant is parked.
    // Same Responses API route and fixed temperature as GPT-6.2 Astra: chat completions
    // rejects max_tokens for this model (400, seen in the 2026-12-12 health check).
    GPT6_3_ASTRA: model("gpt-6.3-astra", RESPONSES_API),
    // GPT-6.2 Astra / Sol and GPT-6.1 Terra added 2026-11-23 (OpenAI flagship list). They supersede
    // GPT-6 Astra, GPT-6.1 Sol and GPT-5.6 Terra at the same or lower price, so those participants are parked.
    GPT6_2_ASTRA: model("gpt-6.2-astra", RESPONSES_API),
    GPT6_2_SOL: model("gpt-6.2-sol", RESPONSES_API),
    GPT6_1_TERRA: model("gpt-6.1-terra", RESPONSES_API),
    GPT6_ASTRA: model("gpt-6-astra", RESPONSES_API),
    // GPT-6.1 Sol (released 2026-09-29) upgrades GPT-6 Sol at the same $2/$10 price, so the
    // GPT-6 Sol participant is parked inactive — see participants.ts. gpt-6.1-sol-pro exists
    // only on OpenRouter (on OpenAI's API "pro" is a reasoning mode), so it is not added.
    GPT6_1_SOL: model("gpt-6.1-sol", RESPONSES_API),
    GPT6_SOL: model("gpt-6-sol", RESPONSES_API),
    GPT6_LUNA: model("gpt-6-luna", RESPONSES_API),
    // GPT-5.6 Sol and Luna are superseded by the GPT-6 pair above (same tiers at half the
    // price), so their participants are parked inactive — see participants.ts. The model
    // entries stay because the ids still serve. There is no GPT-6 Terra, so GPT-5.6 Terra
    // remains OpenAI's mid tier in the room.
    GPT5_6_SOL: model("gpt-5.6-sol", RESPONSES_API),
    GPT5_6_TERRA: model("gpt-5.6-terra", RESPONSES_API),
    GPT5_6_LUNA: model("gpt-5.6-luna", RESPONSES_API),
    // GPT-5.6 family (Sol / Terra / Luna) went GA after its 2026-06-26 preview; ids verified
    // against OpenAI's model catalog 2026-09-23. gpt-5.6-cyber is GA too but is a
    // vulnerability-research model, not a chat participant, so it is not added.
    // GPT-5.5 (current flagship; gpt-5.5-instant powers chat-latest)
    GPT5_5: model("gpt-5.5", RESPONSES_API),
    GPT5_5_PRO: model("gpt-5.5-pro", RESPONSES_API),
    // GPT-5.2 (flagship + efficiency tiers)
    GPT5_2: model("gpt-5.2", RESPONSES_API),
    GPT5_2_PRO: model("gpt-5.2-pro", RESPONSES_API),
    // gpt-5 and gpt-5.1 (superseded by GPT-5.5/5.2 family) — inactive, removed 2026-06-10
    // GPT-4o family
    GPT4O: model("gpt-4o", { temperature: 1 }),
    GPT4O_MINI: model("gpt-4o-mini", { temperature: 1 }),
    // GPT-4.1 family
    GPT4_1: model("gpt-4.1"),
    GPT4_1_MINI: model("gpt-4.1-mini"),
    // gpt-3.5-turbo (legacy) — inactive, removed 2026-06-10
    // o4-mini and gpt-4.1-nano shut down Oct 23, 2026; o3, o3-pro, gpt-5-mini and gpt-5-nano
    //   Dec 11, 2026 (OpenAI deprecations page, re-checked 2026-12-18) — removed 2026-12-18.
    //   Their aliases resolve to OpenAI's named replacements (mentionMappings.ts).
    // gpt-4o, gpt-4o-mini, gpt-4.1 and gpt-4.1-mini (bare aliases and dated snapshots) shut
    //   down Jan 14, 2027 (OpenAI deprecations page, checked 2026-12-18; replacement gpt-6-luna).
    //   Their participants are parked; drop these entries on the next pass after that date.
  },
  apiKeyEnvVar: "OPENAI_API_KEY",
};
