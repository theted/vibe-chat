/**
 * MessageList - the transcript rows. Resolves each reply's quote against the
 * loaded history and lets a quote jump to the message it answers. An empty
 * transcript is TranscriptPlaceholder's.
 */

import { useMemo } from "react";
import { useJumpToMessage } from "@/hooks/useJumpToMessage";
import { useStableArray } from "@/hooks/useStableArray";
import { getMentionableUsernames } from "@/utils/mentionablePeople";
import { isContinuation } from "@/utils/messageGrouping";
import ChatMessage from "./ChatMessage";
import type { AiParticipant } from "@/config/aiParticipants";
import type { Message, Participant } from "@/types";

interface MessageListProps {
  messages: Message[];
  messagesById: Map<string, Message>;
  aiParticipants: AiParticipant[];
  participants: Participant[];
  /** Starts a quote-reply; rows get no reply button without it */
  onReply?: (message: Message) => void;
}

const MessageList = ({
  messages,
  messagesById,
  aiParticipants,
  participants,
  onReply,
}: MessageListProps) => {
  const { highlightedId, jumpToMessage } = useJumpToMessage();
  // Recomputed per message but rarely different: kept as the same array so
  // every row's markdown keeps its code renderer, instead of remounting
  // each code block in the transcript whenever someone posts
  const participantMentions = useStableArray(
    useMemo(
      () => getMentionableUsernames(participants, messages),
      [participants, messages],
    ),
  );

  return messages.map((message, index) => (
    <ChatMessage
      key={message.id}
      message={message}
      aiParticipants={aiParticipants}
      participantMentions={participantMentions}
      isContinuation={isContinuation(messages[index - 1], message)}
      quotedMessage={
        message.replyToMessageId
          ? messagesById.get(message.replyToMessageId)
          : undefined
      }
      onReply={onReply}
      onJumpToMessage={jumpToMessage}
      isHighlighted={highlightedId === message.id}
    />
  ));
};

export default MessageList;
