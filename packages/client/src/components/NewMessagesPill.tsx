/**
 * NewMessagesPill - shown when messages arrive while the reader is scrolled
 * up: who has been talking, in their voice colours, and whether any of it was
 * for the reader. Clicking goes to the first one, so it reads in order.
 */

import { useMemo } from "react";
import { useVoiceStyle } from "@/context/VoiceContext";
import { useAIMetadata } from "@/hooks/useAIMetadata";
import { isAddressedTo } from "@/utils/addressed";
import { messageElementId } from "@/utils/messageAnchor";
import type { AiParticipant } from "@/config/aiParticipants";
import type { Message } from "@/types";

const MAX_FACES = 3;

interface SenderFaceProps {
  message: Message;
  aiParticipants: AiParticipant[];
}

const SenderFace = ({ message, aiParticipants }: SenderFaceProps) => {
  const { senderName, senderEmoji, voiceKey } = useAIMetadata(
    message,
    aiParticipants,
  );
  const voice = useVoiceStyle(voiceKey);
  const isAI = message.senderType === "ai";

  return (
    <span
      className={`new-pill-face ${isAI ? "voice-tile" : "bg-raised"}`}
      style={voice}
      title={senderName}
    >
      {isAI ? senderEmoji || "🤖" : senderName.charAt(0).toUpperCase()}
    </span>
  );
};

interface NewMessagesPillProps {
  unread: Message[];
  aiParticipants: AiParticipant[];
  username: string;
}

const NewMessagesPill = ({
  unread,
  aiParticipants,
  username,
}: NewMessagesPillProps) => {
  const jumpToFirst = () =>
    document
      .getElementById(messageElementId(unread[0].id))
      // The divider above the row stays in view (scroll-margin on the row)
      ?.scrollIntoView({ block: "start" });

  // One face per sender, the latest talkers first
  const speakers = useMemo(
    () => [
      ...new Map(
        [...unread].reverse().map((message) => [message.sender, message]),
      ).values(),
    ],
    [unread],
  );
  const forReader = useMemo(
    () => unread.filter((message) => isAddressedTo(message, username)).length,
    [unread, username],
  );

  return (
    <button type="button" className="new-pill" onClick={jumpToFirst}>
      <span className="flex -space-x-1.5" aria-hidden="true">
        {speakers.slice(0, MAX_FACES).map((message) => (
          <SenderFace
            key={message.sender}
            message={message}
            aiParticipants={aiParticipants}
          />
        ))}
      </span>
      <span>
        {unread.length} new {unread.length === 1 ? "message" : "messages"}
      </span>
      {forReader > 0 && (
        <span className="new-pill-mine">{forReader} for you</span>
      )}
    </button>
  );
};

export default NewMessagesPill;
