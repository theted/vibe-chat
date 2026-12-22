import {
  DEFAULT_TEMPERATURE,
  DEFAULT_MAX_TOKENS,
} from "@/config/aiProviders/constants.js";
import type { AIProvider } from "@/types/index.js";

export const ANTHROPIC: AIProvider = {
  name: "Anthropic",
  models: {
    // Fable 5.2 added 2026-11-23: GA, cheaper than 5.1 ($8/$40 vs $10/$50). Always-on thinking, no temperature.
    CLAUDE_FABLE_5_2: {
      id: "claude-fable-5-2",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    // Thinking is always on and temperature is rejected, so none is declared.
    // Not the provider default (see defaults.ts): 2.5x Opus 5.6 pricing.
    CLAUDE_FABLE_5_1: {
      id: "claude-fable-5-1",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    // Opus 5.6 and Sonnet 5.6: adaptive thinking is always on, so no temperature.
    CLAUDE_OPUS_5_6: {
      id: "claude-opus-5-6",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    CLAUDE_SONNET_5_6: {
      id: "claude-sonnet-5-6",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    // Thinking is adaptive and always on here too, so no temperature.
    CLAUDE_OPUS_5_5: {
      id: "claude-opus-5-5",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    // Rejects non-default sampling values (HTTP 400), so no temperature.
    CLAUDE_SONNET_5_5: {
      id: "claude-sonnet-5-5",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    // Same sampling rule as Sonnet 5.5: non-default values are a 400, so no temperature.
    CLAUDE_HAIKU_5_5: {
      id: "claude-haiku-5-5",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    CLAUDE_OPUS_5: {
      id: "claude-opus-5",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    CLAUDE_SONNET_5: {
      id: "claude-sonnet-5",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    // Opus 4.7 and later reject non-default sampling values (HTTP 400), so no temperature.
    CLAUDE_OPUS_4_8: {
      id: "claude-opus-4-8",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    CLAUDE_OPUS_4_7: {
      id: "claude-opus-4-7",
      maxTokens: DEFAULT_MAX_TOKENS,
    },
    CLAUDE_OPUS_4_6: {
      id: "claude-opus-4-6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    CLAUDE_SONNET_4_6: {
      id: "claude-sonnet-4-6",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    CLAUDE_HAIKU_4_5: {
      id: "claude-haiku-4-5-20251001",
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE,
    },
    // claude-opus-4-1-20250805 retired 2026-08-05 (API returns errors) — removed 2026-10-07.
    // claude-sonnet-4-5-20250929 retired 2026-11-30 (Anthropic model deprecations page) — removed
    //   2026-12-18. Its alias resolves to Sonnet 5.5 (lookups.ts).
    // claude-3-7-sonnet and claude-3-5-haiku retired Feb 19, 2026 (API returns 404) — removed
    // claude-sonnet-4 and claude-opus-4 retire 2026-06-15; claude-opus-4-5 inactive — removed 2026-06-10
    // claude-fable-5 / claude-mythos-5 suspended 2026-06-12 by US export-control directive — removed.
    // claude-fable-5-1 (above) is generally available per Anthropic's model docs, checked 2026-09-11;
    //   claude-mythos-5-1 stays invitation-only (Project Glasswing), so it is not added.
    // claude-opus-5-5 added 2026-09-23: released 2026-09-22, now Anthropic's recommended
    //   default and cheaper than Opus 5 ($4/$20 vs $5/$25). Opus 5 and 4.x are legacy but
    //   still served, so they stay in the room.
    // claude-sonnet-5-5 added 2026-10-07: released 2026-09-28 at Sonnet 5's price ($2/$10).
    //   Sonnet 5 is still served and stays, matching how Opus 5 stayed beside Opus 5.5.
    // claude-haiku-5-5 added 2026-10-08: released 2026-10-07, priced from $0.10/$0.50 (prompts
    //   over 100K tokens cost 5x). Haiku 4.5 is still active, so it stays; its retirement is
    //   "not sooner than 2026-10-15", so check its status on the next pass.
    // claude-opus-5-6 and claude-sonnet-5-6 added 2026-12-22: released 2026-12-21 at the prices of
    //   Opus 5.5 ($4/$20) and Sonnet 5.5 ($2/$10). Opus 5.6 is Anthropic's recommended default.
    //   The 5.5 models are legacy but still served, so they stay in the room.
    // claude-opus-4-7 / claude-opus-4-8 temperature dropped 2026-10-08: Anthropic's docs list
    //   non-default sampling values as a 400 on every model from 4.7 on.
    // claude-fable-5 is served again (legacy) but not re-added: Fable 5.1 replaces it at the same price.
  },
  apiKeyEnvVar: "ANTHROPIC_API_KEY",
};
