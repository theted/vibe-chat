/**
 * AI Model Configuration
 *
 * Maps providers to their environment variable keys and derives
 * which models to initialize when API keys are available.
 *
 * Uses AI_PROVIDERS from @ai-chat/core as source of truth for available
 * models, and participant status in @ai-chat/ai-configs participants.ts as
 * source of truth for which models are enabled.
 */

import { AI_PROVIDERS, AI_DISPLAY_INFO } from "@ai-chat/core";
import { getActiveParticipants } from "@ai-chat/ai-configs";

export type AIConfig = {
  providerKey: string;
  modelKey: string;
  displayName?: string;
  alias?: string;
  emoji?: string;
  traits?: { tempo?: number; chattiness?: number };
};

/**
 * Filters active participant IDs against a comma-separated disable list.
 * Exported for testing.
 */
export const deriveEnabledModels = (
  activeIds: string[],
  disabledCsv = "",
): string[] => {
  const disabled = new Set(
    disabledCsv
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
  return activeIds.filter((id) => !disabled.has(id));
};

/**
 * Enabled AI models for server startup, derived from participant status in
 * @ai-chat/ai-configs (status: "active"). To disable a model everywhere,
 * mark its participant "inactive"; for a server-only disable, list its ID in
 * the DISABLED_AI_MODELS env var (comma-separated).
 */
export const ENABLED_AI_MODELS: string[] = deriveEnabledModels(
  getActiveParticipants().map((participant) => participant.id),
  process.env.DISABLED_AI_MODELS,
);

const ENABLED_AI_MODEL_SET = new Set(ENABLED_AI_MODELS);

const isModelEnabled = (providerKey: string, modelKey: string): boolean =>
  ENABLED_AI_MODEL_SET.has(`${providerKey}_${modelKey}`);

/**
 * Provider key -> the env var holding its API key, read from each provider's
 * own config (`apiKeyEnvVar`) so the two can't disagree.
 */
export const PROVIDER_ENV_VARS: Record<string, string> = Object.fromEntries(
  Object.entries(AI_PROVIDERS).map(([providerKey, { apiKeyEnvVar }]) => [
    providerKey,
    apiKeyEnvVar,
  ]),
);

/**
 * Gets all model keys for a given provider from AI_PROVIDERS
 */
export const getProviderModels = (providerKey: string): string[] => {
  const provider = AI_PROVIDERS[providerKey as keyof typeof AI_PROVIDERS];
  if (!provider?.models) return [];
  return Object.keys(provider.models);
};

/**
 * Creates AI config with display info for a provider/model combination
 */
export const createAIConfig = (
  providerKey: string,
  modelKey: string,
): AIConfig => {
  const config: AIConfig = { providerKey, modelKey };
  const displayKey = `${providerKey}_${modelKey}`;
  if (AI_DISPLAY_INFO[displayKey]) {
    Object.assign(config, AI_DISPLAY_INFO[displayKey]);
  }
  return config;
};

/**
 * AI configs for one provider's enabled models. Which models load is decided
 * by participant status alone; the OPENAI_MODEL_ALLOWLIST env var that used
 * to narrow OpenAI further was removed 2026-12-03 (use DISABLED_AI_MODELS).
 */
export const getProviderAIConfigs = (providerKey: string): AIConfig[] =>
  getProviderModels(providerKey)
    .filter((modelKey) => isModelEnabled(providerKey, modelKey))
    .filter((modelKey) => {
      const displayKey = `${providerKey}_${modelKey}`;
      return AI_DISPLAY_INFO[displayKey] !== undefined;
    })
    .map((modelKey) => createAIConfig(providerKey, modelKey));
