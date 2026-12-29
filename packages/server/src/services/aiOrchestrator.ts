/**
 * AI System Startup (stale-while-revalidate)
 *
 * Every enabled model is instantiated immediately without any API calls, so
 * the server is up in seconds. Models with a fresh success in the health
 * cache are trusted as-is; the rest (new, expired, previously failed, or
 * model-id changed) are health-checked in the background after the server
 * starts serving, and failures are removed from the live participant set.
 *
 * Flags:
 *   AI_CHAT_SKIP_HEALTHCHECK     — disable background health checks entirely
 *   AI_CHAT_RECHECK_AVAILABILITY — ignore the health cache, recheck all models
 */

import { parseBooleanFlag } from "@ai-chat/ai-configs";
import {
  ChatOrchestrator,
  AI_PROVIDERS,
  runWithConcurrencyLimit,
} from "@ai-chat/core";
import {
  type AIConfig,
  PROVIDER_ENV_VARS,
  getProviderAIConfigs,
} from "@/config/aiModels.js";
import {
  classifyModels,
  getHealthTtlMs,
  readHealthCache,
  recordFailure,
  recordSuccess,
} from "./modelHealthCache.js";

const MAX_PARALLEL_HEALTH_CHECKS = 8;
// Provider errors are long; 120 chars cut off the reason (e.g. "requires more
// credits"), which is what an operator needs when models vanish from the roster.
const HEALTH_ERROR_LOG_MAX_CHARS = 400;

type HealthCheckCandidate = {
  /** Participant ID, identical to the orchestrator's aiId. */
  id: string;
  /** Provider model id string (e.g. "gpt-5.5") for cache invalidation. */
  modelId: string;
};

type BackgroundRevalidationOptions = {
  /** Invoked whenever a model is removed from the live participant set. */
  onParticipantsChanged?: () => void;
};

type AISystem = {
  orchestrator: ChatOrchestrator;
  /** Health-checks untrusted models in the background; resolves when done. */
  startBackgroundRevalidation: (
    options?: BackgroundRevalidationOptions,
  ) => Promise<void>;
};

const getModelId = (providerKey: string, modelKey: string): string => {
  const provider = AI_PROVIDERS[providerKey as keyof typeof AI_PROVIDERS];
  return provider?.models[modelKey]?.id ?? modelKey;
};

/** Configs for every enabled model whose provider has an API key set. */
export const collectConfiguredAIs = (): AIConfig[] => {
  // OpenAI first, as it always loaded: the init order is the roster's order
  const providerKeys = new Set(["OPENAI", ...Object.keys(PROVIDER_ENV_VARS)]);

  return [...providerKeys]
    .filter((providerKey) => process.env[PROVIDER_ENV_VARS[providerKey]])
    .flatMap(getProviderAIConfigs);
};

/**
 * Instantiate every enabled model immediately — no API calls, parallelized
 * inside initializeAIs. Failures here are local (bad config), not network.
 * Returns the models that loaded; failures go into the health cache.
 */
const instantiateModels = async (
  orchestrator: ChatOrchestrator,
  aiConfigs: AIConfig[],
): Promise<HealthCheckCandidate[]> => {
  const results = await orchestrator.initializeAIs(aiConfigs, {
    skipHealthCheck: true,
  });

  return results.flatMap(({ providerKey, modelKey, status, error }) => {
    const id = `${providerKey}_${modelKey}`;
    const modelId = getModelId(providerKey, modelKey);
    if (status === "ok") return [{ id, modelId }];
    recordFailure(id, modelId, error ?? "initialization failed");
    return [];
  });
};

/**
 * Health-check one model, record the outcome and drop it from the live
 * participants if it failed. Returns whether it was removed.
 */
const revalidateModel = async (
  orchestrator: ChatOrchestrator,
  { id, modelId }: HealthCheckCandidate,
): Promise<boolean> => {
  const service = orchestrator.aiServices.get(id)?.service;
  if (!service) return false;

  // A check that throws is a failed check
  const isHealthy = await service.validateConfiguration().catch(() => false);
  if (isHealthy) {
    recordSuccess(id, modelId);
    return false;
  }

  const error = service.getLastValidationError?.() ?? "health check failed";
  recordFailure(id, modelId, error);
  orchestrator.removeAI(id);
  console.warn(
    `🩺 ❌ ${id} (${modelId}): ${error.slice(0, HEALTH_ERROR_LOG_MAX_CHARS)} — removed from participants`,
  );
  return true;
};

const revalidateModels = async (
  orchestrator: ChatOrchestrator,
  candidates: HealthCheckCandidate[],
  { onParticipantsChanged }: BackgroundRevalidationOptions,
): Promise<void> => {
  if (candidates.length === 0) {
    console.log(
      "🩺 All models trusted from health cache — nothing to revalidate",
    );
    return;
  }

  console.log(
    `🩺 Background health check: ${candidates.length} model(s), up to ${MAX_PARALLEL_HEALTH_CHECKS} in parallel...`,
  );
  let failures = 0;
  await runWithConcurrencyLimit(
    candidates.map((candidate) => async () => {
      if (await revalidateModel(orchestrator, candidate)) {
        failures += 1;
        onParticipantsChanged?.();
      }
    }),
    MAX_PARALLEL_HEALTH_CHECKS,
  );
  console.log(
    `🩺 Background health check complete: ${candidates.length - failures} ok, ${failures} removed`,
  );
};

export const initializeAISystem = async (): Promise<AISystem> => {
  console.log("🤖 Initializing AI Chat System...");

  const aiConfigs = collectConfiguredAIs();
  if (aiConfigs.length === 0) {
    console.warn(
      "⚠️  No AI API keys found! Please set API keys in environment variables.",
    );
    console.warn(
      `Available keys: ${[...new Set(Object.values(PROVIDER_ENV_VARS))].join(", ")}`,
    );
  }

  const skipHealthCheck = parseBooleanFlag(
    process.env.AI_CHAT_SKIP_HEALTHCHECK,
  );
  const recheckAll = parseBooleanFlag(process.env.AI_CHAT_RECHECK_AVAILABILITY);

  const orchestrator = new ChatOrchestrator();
  const candidates = await instantiateModels(orchestrator, aiConfigs);
  const { trusted, toCheck } = classifyModels(candidates, readHealthCache(), {
    ttlMs: getHealthTtlMs(),
    recheckAll,
  });

  console.log(
    `✅ Loaded ${candidates.length}/${aiConfigs.length} AI services ` +
      `(${trusted.length} trusted from health cache, ${toCheck.length} queued for background check)`,
  );
  if (skipHealthCheck) {
    console.log(
      "⚠️  AI_CHAT_SKIP_HEALTHCHECK — background health checks disabled",
    );
  } else if (recheckAll) {
    console.log(
      "⚠️  AI_CHAT_RECHECK_AVAILABILITY — health cache ignored, rechecking all models",
    );
  }

  const startBackgroundRevalidation = async (
    options: BackgroundRevalidationOptions = {},
  ): Promise<void> => {
    if (skipHealthCheck) return;
    await revalidateModels(orchestrator, toCheck, options);
  };

  return { orchestrator, startBackgroundRevalidation };
};
