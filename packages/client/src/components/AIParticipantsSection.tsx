/**
 * AIParticipantsSection Component - every model in the room, unfolded from
 * the start: a search box and the models grouped by provider. It can be
 * folded away to keep the sidebar short.
 */

import { useId, useState } from "react";
import { normalizeAliasKey } from "@/utils/ai";
import { getModelPickHint } from "@/utils/privateChat";
import {
  groupAiParticipantsByProvider,
  type NormalizedAiParticipant,
} from "@/utils/participants";
import Icon from "./Icon";
import ProviderModels from "./ProviderModels";
import type { AiParticipant } from "@/config/aiParticipants";
import type { PrivateRoster } from "@/types";

interface AIParticipantsSectionProps {
  aiList: NormalizedAiParticipant[];
  isAITyping: (ai: NormalizedAiParticipant) => boolean;
  onAISelect?: (ai: AiParticipant) => void;
  /** The private chat's cast; null in the main room */
  privateRoster: PrivateRoster | null;
}

const matchesQuery = (ai: NormalizedAiParticipant, query: string): boolean =>
  !query ||
  [ai.displayName, ai.alias, ai.provider].some((value) =>
    normalizeAliasKey(value).includes(query),
  );

const byName = (a: NormalizedAiParticipant, b: NormalizedAiParticipant) =>
  a.displayName.toLowerCase().localeCompare(b.displayName.toLowerCase());

const AIParticipantsSection = ({
  aiList,
  isAITyping,
  onAISelect,
  privateRoster,
}: AIParticipantsSectionProps) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [query, setQuery] = useState("");
  const listId = useId();

  const normalizedQuery = normalizeAliasKey(query);
  const matchingModels = aiList
    .filter((ai) => matchesQuery(ai, normalizedQuery))
    .sort(byName);
  const providers = [...groupAiParticipantsByProvider(matchingModels)].sort(
    ([a], [b]) => a.localeCompare(b),
  );

  return (
    <section>
      <h3 className="px-2 pt-3">
        <button
          type="button"
          onClick={() => setIsExpanded((expanded) => !expanded)}
          aria-expanded={isExpanded}
          aria-controls={listId}
          className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 font-display text-sm font-semibold text-fg transition-colors hover:bg-raised"
        >
          <Icon
            name="chevron-right"
            className={`h-3.5 w-3.5 text-faint transition-transform ${
              isExpanded ? "rotate-90" : ""
            }`}
          />
          All models
          <span className="ml-auto font-sans text-xs font-normal tabular-nums text-faint">
            {aiList.length}
          </span>
        </button>
      </h3>

      {isExpanded && (
        <div id={listId}>
          <div className="px-5 pb-1 pt-2">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a model or lab"
              aria-label="Find a model or lab"
              className="w-full rounded-md border border-line bg-canvas px-2.5 py-1.5 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none"
            />
            {onAISelect && (
              <p className="pt-2 text-xs text-faint">
                {getModelPickHint(privateRoster)}
              </p>
            )}
          </div>

          {providers.length === 0 && (
            <p className="px-5 py-2 text-xs text-faint">
              No model matches “{query}”.
            </p>
          )}

          {providers.map(([provider, models]) => (
            <ProviderModels
              key={provider}
              provider={provider}
              models={models}
              isAITyping={isAITyping}
              onAISelect={onAISelect}
              privateRoster={privateRoster}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default AIParticipantsSection;
