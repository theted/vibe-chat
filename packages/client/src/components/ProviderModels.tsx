/**
 * ProviderModels - one lab's models in the sidebar, under its name.
 */

import { getModelSelection } from "@/utils/privateChat";
import { getModelVoiceKey } from "@/utils/voice";
import ModelRow from "./ModelRow";
import type { AiParticipant } from "@/config/aiParticipants";
import type { PrivateRoster } from "@/types";
import type { NormalizedAiParticipant } from "@/utils/participants";

interface ProviderModelsProps {
  provider: string;
  models: NormalizedAiParticipant[];
  isAITyping: (ai: NormalizedAiParticipant) => boolean;
  onAISelect?: (ai: AiParticipant) => void;
  privateRoster: PrivateRoster | null;
}

const ProviderModels = ({
  provider,
  models,
  isAITyping,
  onAISelect,
  privateRoster,
}: ProviderModelsProps) => (
  <div className="px-2 pt-3">
    <div className="flex items-center gap-2 px-3 pb-1 text-xs">
      <span
        className="font-semibold text-muted"
        data-testid={`ai-provider-${provider}`}
      >
        {provider}
      </span>
      <span className="ml-auto tabular-nums text-faint">{models.length}</span>
    </div>
    <ul>
      {models.map((ai) => {
        const { isMember, canSelect, title } = getModelSelection(
          ai.id,
          ai.displayName,
          privateRoster,
        );
        return (
          <ModelRow
            key={ai.id}
            name={ai.displayName}
            emoji={ai.emoji}
            voiceKey={getModelVoiceKey(ai)}
            isTyping={isAITyping(ai)}
            isPrivatePartner={isMember}
            title={title}
            onSelect={
              onAISelect && canSelect ? () => onAISelect(ai) : undefined
            }
            testId={`ai-name-${ai.id}`}
          />
        );
      })}
    </ul>
  </div>
);

export default ProviderModels;
