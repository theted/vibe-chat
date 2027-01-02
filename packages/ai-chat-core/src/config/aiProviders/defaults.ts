/**
 * Default model mappings for each provider
 * Centralizes the logic for selecting default models when none are specified
 */

import { AI_PROVIDERS } from "./registry.js";
import type { AIModel, AIProvider } from "@/types/index.js";

/**
 * Providers whose default is NOT their first declared model.
 *
 * Every other provider falls back to the first entry in its `models` object,
 * which by convention is the newest. Deriving the fallback means a provider can
 * never silently end up without a default — previously nine providers had no
 * mapping at all, and two more pointed at model keys that had been removed, so
 * callers omitting a model got `undefined`.
 */
const EXPLICIT_DEFAULTS = new Map<AIProvider, string>([
  // Fable 5.2 is listed first but costs 2x Opus 5.6, Anthropic's recommended default.
  [AI_PROVIDERS.ANTHROPIC, "CLAUDE_OPUS_5_6"],
  // Grok 5 Beta is listed first but our xAI team can't call it yet (2027-01-02).
  [AI_PROVIDERS.GROK, "GROK_4_7"],
  [AI_PROVIDERS.LLAMA, "LLAMA_4_MAVERICK"],
  [AI_PROVIDERS.AMAZON, "NOVA_PRO_V1"],
  [AI_PROVIDERS.PERPLEXITY, "SONAR_PRO"],
  [AI_PROVIDERS.NOUS, "HERMES_4_405B"],
  // Newer but lighter or preview models are listed first; the flagship stays the default.
  [AI_PROVIDERS.MINIMAX, "MINIMAX_M3"],
  [AI_PROVIDERS.STEPFUN, "STEP_3_7_FLASH"],
  [AI_PROVIDERS.THINKING_MACHINES, "INKLING"],
]);

const resolveDefaultModel = (provider: AIProvider): AIModel => {
  const preferredKey = EXPLICIT_DEFAULTS.get(provider);
  return (
    (preferredKey ? provider.models[preferredKey] : undefined) ??
    Object.values(provider.models)[0]
  );
};

/**
 * Default models for each provider, keyed by provider display name.
 */
export const DEFAULT_MODELS: Record<string, AIModel> = Object.fromEntries(
  Object.values(AI_PROVIDERS).map((provider) => [
    provider.name,
    resolveDefaultModel(provider),
  ]),
);
