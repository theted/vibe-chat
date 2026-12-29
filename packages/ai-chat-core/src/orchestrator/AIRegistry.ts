/**
 * AIRegistry - Owns the set of initialized AI services.
 *
 * Holds the live `services` Map that the orchestrator exposes (and that the
 * server and tests read and mutate directly), so its identity is preserved
 * across the orchestrator's lifetime.
 */

import { normalizeAliasKey, toMentionHandle } from "@ai-chat/ai-configs";
import { AIServiceFactory } from "@/services/AIServiceFactory.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";
import {
  resolveTraits,
  type ConfiguredTraits,
} from "@/utils/orchestrator/traits.js";
import { runWithConcurrencyLimit } from "@/utils/concurrency.js";

const MAX_PARALLEL_AI_INITIALIZATIONS = 8;

export type ModelInitResult = {
  providerKey: string;
  modelKey: string;
  status: "ok" | "error";
  error?: string;
};

export type AIInitConfig = {
  providerKey: string;
  modelKey: string;
  displayName?: string;
  alias?: string;
  emoji?: string;
  traits?: ConfiguredTraits;
};

/** Create and initialize one AI's service, and the record kept for it. */
const createServiceRecord = async (
  config: AIInitConfig,
  validateOnInit: boolean,
): Promise<OrchestratorAIService & { id: string }> => {
  const service = AIServiceFactory.createServiceByName(
    config.providerKey,
    config.modelKey,
  );
  await service.initialize({ validateOnInit });

  const aiId = `${config.providerKey}_${config.modelKey}`;
  const displayName =
    config.displayName || `${service.getName()} ${service.getModel()}`;
  const rawAlias = config.alias || displayName;
  const alias = toMentionHandle(rawAlias, displayName);

  return {
    service,
    config,
    id: aiId,
    name: service.getName(),
    displayName,
    displayAlias: rawAlias,
    alias,
    normalizedAlias: normalizeAliasKey(alias),
    emoji: config.emoji || "🤖",
    isActive: true,
    traits: resolveTraits(aiId, config.traits),
  };
};

const warnAboutFailures = (failedConfigs: AIInitConfig[]): void => {
  if (failedConfigs.length === 0) return;

  console.warn(`⚠️  ${failedConfigs.length} AI model(s) failed to initialize:`);
  failedConfigs.forEach(({ providerKey, modelKey, displayName, alias }) => {
    const aiId = `${providerKey}_${modelKey}`;
    console.warn(`   • ${displayName || alias || aiId} (${aiId})`);
  });
};

export class AIRegistry {
  readonly services: Map<string, OrchestratorAIService> = new Map();

  /**
   * Ids of the AIs taking part, in the order they were registered. Derived
   * from `services` on every read, so the two can't drift apart.
   */
  get activeIds(): string[] {
    return [...this.services]
      .filter(([, ai]) => ai.isActive)
      .map(([aiId]) => aiId);
  }

  /**
   * Initialize the given AI configs in parallel (bounded) and register each
   * one that succeeds. A second initialize() for the same model replaces its
   * service and keeps its place. Results come in the order the models
   * finished, not the order they were given.
   */
  async initialize(
    aiConfigs: AIInitConfig[],
    options?: { skipHealthCheck?: boolean },
  ): Promise<ModelInitResult[]> {
    const validateOnInit = !(options?.skipHealthCheck ?? false);
    const results: ModelInitResult[] = [];
    const failedConfigs: AIInitConfig[] = [];

    const tasks = aiConfigs.map((config) => async () => {
      const { providerKey, modelKey } = config;
      try {
        const record = await createServiceRecord(config, validateOnInit);
        this.services.set(record.id, record);
        results.push({ providerKey, modelKey, status: "ok" });
      } catch (error) {
        console.error(
          `Failed to initialize AI ${providerKey}_${modelKey}:`,
          error,
        );
        results.push({
          providerKey,
          modelKey,
          status: "error",
          error: error instanceof Error ? error.message : String(error),
        });
        failedConfigs.push(config);
      }
    });

    await runWithConcurrencyLimit(tasks, MAX_PARALLEL_AI_INITIALIZATIONS);

    console.info(`Initialized ${this.services.size} AI services`);
    warnAboutFailures(failedConfigs);
    return results;
  }

  /** Remove a service. Returns true if it existed. */
  remove(aiId: string): boolean {
    return this.services.delete(aiId);
  }

  clear(): void {
    this.services.clear();
  }
}
