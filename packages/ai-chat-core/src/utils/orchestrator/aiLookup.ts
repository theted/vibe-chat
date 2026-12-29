import { normalizeAliasKey, toMentionHandle } from "@ai-chat/ai-configs";
import type { IAIService } from "@/types/index.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import type {
  ConfiguredTraits,
  ResolvedTraits,
} from "@/utils/orchestrator/traits.js";

export type OrchestratorAIService = {
  id?: string;
  name?: string;
  displayName?: string;
  displayAlias?: string;
  alias?: string;
  normalizedAlias?: string;
  emoji?: string;
  isActive?: boolean;
  isGenerating?: boolean;
  traits?: ResolvedTraits;
  config?: {
    providerKey?: string;
    modelKey?: string;
    displayName?: string;
    alias?: string;
    traits?: ConfiguredTraits;
  };
  service?: IAIService;
};

/**
 * The fields of a message that identify its sender - all
 * findAIFromContextMessage needs, so lighter records (digest speakers) can
 * be matched too.
 */
export type MessageSender = Pick<
  ContextMessage,
  | "aiId"
  | "alias"
  | "displayName"
  | "modelKey"
  | "normalizedAlias"
  | "providerKey"
  | "sender"
  | "senderType"
>;

/**
 * The AI a normalised handle names. An exact alias match anywhere wins over
 * a display-name or model-key match, so this agrees with mention routing
 * (which compares aliases only) no matter what order the AIs were loaded in.
 * The provider name (`name`) is shared by all of a provider's models and is
 * deliberately not matched: it would pick whichever happened to load first.
 */
export const findAIByNormalizedAlias = (
  aiServices: Map<string, OrchestratorAIService>,
  normalizedAlias?: string | null,
) => {
  if (!normalizedAlias) return null;
  const ais = [...aiServices.values()];
  const matchers: Array<(ai: OrchestratorAIService) => string | undefined> = [
    (ai) => ai.normalizedAlias,
    (ai) => normalizeAliasKey(ai.displayName),
    (ai) => normalizeAliasKey(ai.config?.modelKey),
  ];
  for (const keyOf of matchers) {
    const match = ais.find((ai) => keyOf(ai) === normalizedAlias);
    if (match) return match;
  }
  return null;
};

export const findAIFromContextMessage = (
  aiServices: Map<string, OrchestratorAIService>,
  message: MessageSender | null | undefined,
) => {
  if (!message) return null;

  const byId = message.aiId && aiServices.get(message.aiId);
  if (byId) return byId;

  if (message.providerKey && message.modelKey) {
    const providerKey = normalizeAliasKey(message.providerKey);
    const modelKey = normalizeAliasKey(message.modelKey);
    const byModel = [...aiServices.values()].find(
      ({ config }) =>
        config &&
        normalizeAliasKey(config.providerKey) === providerKey &&
        normalizeAliasKey(config.modelKey) === modelKey,
    );
    if (byModel) return byModel;
  }

  const candidates = [
    message.alias,
    message.normalizedAlias,
    message.modelKey,
    message.displayName,
    message.sender,
  ];

  for (const candidate of candidates) {
    const ai = findAIByNormalizedAlias(
      aiServices,
      normalizeAliasKey(candidate),
    );
    if (ai) return ai;
  }

  return null;
};

/** What to write after the "@" to address the AI. */
export const getMentionTokenForAI = (ai: OrchestratorAIService | null) => {
  if (!ai) return null;
  if (ai.alias) return ai.alias;
  return toMentionHandle(ai.displayName || ai.name || ai.id);
};

/** The registry gives every AI a display name; the rest covers bare records. */
export const getAIDisplayName = (ai: OrchestratorAIService | null): string =>
  ai?.displayName?.trim() || ai?.name || ai?.id || "";
