/**
 * MentionChip - an @mention inside a message. Mentions of a model wear that
 * model's voice colour so you can see who was called before they answer;
 * mentions of people stay neutral.
 */

import { useMemo } from "react";
import { useVoiceStyle } from "@/context/VoiceContext";
import { resolveMentionVoiceKey } from "@/utils/mentions";
import type { AiParticipant } from "@/config/aiParticipants";

interface MentionChipProps {
  text: string;
  aiParticipants: AiParticipant[];
}

const MentionChip = ({ text, aiParticipants }: MentionChipProps) => {
  const voiceKey = useMemo(
    () => resolveMentionVoiceKey(text, aiParticipants),
    [text, aiParticipants],
  );
  const voice = useVoiceStyle(voiceKey);

  return (
    <span
      className={voiceKey ? "mention-chip mention-chip-voice" : "mention-chip"}
      style={voice}
    >
      {text}
    </span>
  );
};

export default MentionChip;
