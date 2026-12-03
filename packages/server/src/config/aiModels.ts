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
 * Parses an allowlist env var and filters to valid model keys
 */
export const parseModelAllowlist = (
  envVarName: string,
  validKeys: string[],
): string[] => {
  const rawList = process.env[envVarName];
  if (!rawList) return [];

  const normalized = rawList
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => item.replace(/-/g, "_").toUpperCase());

  return normalized.filter((item) => validKeys.includes(item));
};

/**
 * Gets AI configs for a specific provider, optionally filtered by allowlist
 */
export const getProviderAIConfigs = (
  providerKey: string,
  allowlistEnvVar?: string,
): AIConfig[] => {
  const allModels = getProviderModels(providerKey);
  if (allModels.length === 0) return [];

  let selectedModels = allModels;

  // Apply allowlist if provided and has valid entries
  if (allowlistEnvVar) {
    const allowlist = parseModelAllowlist(allowlistEnvVar, allModels);
    if (allowlist.length > 0) {
      selectedModels = allowlist;
    } else if (process.env[allowlistEnvVar]) {
      console.warn(
        `⚠️  ${allowlistEnvVar} did not match any supported ${providerKey} models; using all available.`,
      );
    }
  }

  return selectedModels
    .filter((modelKey) => isModelEnabled(providerKey, modelKey))
    .filter((modelKey) => {
      const displayKey = `${providerKey}_${modelKey}`;
      return AI_DISPLAY_INFO[displayKey] !== undefined;
    })
    .map((modelKey) => createAIConfig(providerKey, modelKey));
};
