/** The orchestrator's AI services as the participant list clients see. */
import type { ActiveAIParticipant } from "@/types.js";

type OrchestratorAIServiceInfo = {
  id?: string;
  name?: string;
  displayName?: string;
  displayAlias?: string;
  alias?: string;
  emoji?: string;
  normalizedAlias?: string;
  config?: {
    providerKey?: string;
  };
  isActive?: boolean;
};

/** The trimmed string, or the fallback when there is nothing in it. */
const resolveText = (value: unknown, fallback: string): string =>
  (typeof value === "string" && value.trim()) || fallback;

const toParticipant = (ai: OrchestratorAIServiceInfo): ActiveAIParticipant => {
  const name = resolveText(ai.name, "AI");
  const displayName = resolveText(ai.displayName, name);
  const alias = resolveText(
    ai.displayAlias,
    resolveText(ai.alias, displayName),
  );

  return {
    id: resolveText(ai.id, alias),
    name: displayName,
    displayName,
    alias,
    mentionAlias: resolveText(ai.alias, alias),
    normalizedAlias: resolveText(ai.normalizedAlias, alias),
    emoji: ai.emoji,
    provider: resolveText(ai.name, ai.config?.providerKey || "AI"),
    status: ai.isActive ? "active" : "inactive",
  };
};

export const transformAIServicesToParticipants = (
  aiServices: Map<string, unknown>,
): ActiveAIParticipant[] =>
  Array.from(aiServices.values())
    .filter(
      (ai): ai is OrchestratorAIServiceInfo =>
        Boolean(ai) && typeof ai === "object",
    )
    .map(toParticipant);
