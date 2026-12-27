/**
 * MessageList - the transcript rows. Resolves each reply's quote against the
 * loaded history and lets a quote jump to the message it answers.
 */

import { useMemo } from "react";
import { useJumpToMessage } from "@/hooks/useJumpToMessage";
import { useStableArray } from "@/hooks/useStableArray";
import { isAddressedTo } from "@/utils/addressed";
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
  /** The reader's name, to mark what is addressed to them */
  username?: string;
  /** Where the "new since you scrolled up" line goes */
  firstUnreadId?: string;
  /** Folds very long answers; off where there is only one voice to read */
  isFoldable?: boolean;
}

const MessageList = ({
  messages,
  messagesById,
  aiParticipants,
  participants,
  onReply,
  username = "",
  firstUnreadId,
  isFoldable = false,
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

  if (messages.length === 0) {
    return (
      <div className="px-6 pt-[18vh] text-center">
        <p className="wordmark text-3xl sm:text-4xl">Nothing said yet.</p>
        <p className="mt-2 text-[15px] text-muted">
          Say hello, or type @ to bring a model in.
        </p>
      </div>
    );
  }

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
      isForReader={isAddressedTo(message, username)}
      isFirstUnread={firstUnreadId === message.id}
      isFoldable={isFoldable}
    />
  ));
};

export default MessageList;
