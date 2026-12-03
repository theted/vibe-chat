import type { IAIService } from "@/types/index.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import type {
  ConfiguredTraits,
  ResolvedTraits,
} from "@/utils/orchestrator/traits.js";
import { normalizeAlias, toMentionAlias } from "@/utils/stringUtils.js";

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
  const ais = [...aiServices.values()].filter(Boolean);
  const matchers: Array<(ai: OrchestratorAIService) => string | undefined> = [
    (ai) => ai.normalizedAlias,
    (ai) => normalizeAlias(ai.displayName),
    (ai) => normalizeAlias(ai.config?.modelKey),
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

  if (message.aiId && aiServices.has(message.aiId)) {
    return aiServices.get(message.aiId);
  }

  if (message.providerKey && message.modelKey) {
    const providerKey = normalizeAlias(message.providerKey);
    const modelKey = normalizeAlias(message.modelKey);
    for (const ai of aiServices.values()) {
      if (!ai?.config) continue;
      if (
        normalizeAlias(ai.config.providerKey) === providerKey &&
        normalizeAlias(ai.config.modelKey) === modelKey
      ) {
        return ai;
      }
    }
  }

  const candidates = [
    message.alias,
    message.normalizedAlias,
    message.modelKey,
    message.displayName,
    message.sender,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const ai = findAIByNormalizedAlias(aiServices, normalizeAlias(candidate));
    if (ai) return ai;
  }

  return null;
};

export const getMentionTokenForAI = (ai: OrchestratorAIService | null) => {
  if (!ai) return null;
  if (ai.alias) return ai.alias;
  if (ai.displayName) return toMentionAlias(ai.displayName);
  return toMentionAlias(ai.name || ai.id || "");
};

export const getAIDisplayName = (ai: OrchestratorAIService | null) => {
  if (!ai) return "";
  const candidates = [
    ai.displayName,
    ai.config?.displayName,
    ai.displayAlias,
    ai.config?.alias,
    ai.config?.modelKey,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed) return trimmed;
    }
  }

  if (typeof ai.service?.getModel === "function") {
    const model = ai.service.getModel();
    if (model) return model;
  }

  return ai.name || ai.id || "";
};
