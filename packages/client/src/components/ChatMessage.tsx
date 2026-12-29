/**
 * ChatMessage Component - one row of the transcript. AI rows carry their
 * provider's voice colour; consecutive rows from one sender drop the header.
 * (Body markdown and AI metadata are extracted.)
 */

import { memo } from "react";
import { formatMessageTime } from "@/utils/formatters";
import { messageElementId } from "@/utils/messageAnchor";
import { getMessageVoiceKey } from "@/utils/messageSender";
import { useVoiceStyle } from "@/context/VoiceContext";
import { useAIMetadata } from "@/hooks/useAIMetadata";
import CollapsibleBody from "./CollapsibleBody";
import Icon from "./Icon";
import MessageAvatar from "./MessageAvatar";
import MessageMarkdown from "./MessageMarkdown";
import ReplyQuote from "./ReplyQuote";
import SystemMessage from "./SystemMessage";
import type { Message } from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

interface ChatMessageProps {
  message: Message;
  aiParticipants?: AiParticipant[];
  /** People whose @mentions chip (see getMentionableUsernames) */
  participantMentions?: string[];
  /** The message this one replies to, when still in the loaded history */
  quotedMessage?: Message;
  /** Same sender as the row above: render without name and avatar */
  isContinuation?: boolean;
  /** Starts a quote-reply to this message; no reply button without it */
  onReply?: (message: Message) => void;
  /** Scrolls to a loaded message, for clicking a reply's quote */
  onJumpToMessage?: (messageId: string) => void;
  /** Flashed after a jump landed on it */
  isHighlighted?: boolean;
  /** The reader is mentioned or quoted here */
  isForReader?: boolean;
  /** First message to arrive while the reader was scrolled up */
  isFirstUnread?: boolean;
  /** Very long answers are folded */
  isFoldable?: boolean;
}

// Shown on hover, and on touch once a tap focuses the row; it ignores taps
// while hidden so an invisible button can't start a reply by accident
const REPLY_BUTTON_CLASSES =
  "pointer-events-none absolute -top-3 right-4 z-10 flex h-7 w-7 items-center justify-center rounded-md border border-line bg-raised text-muted opacity-0 shadow-sm transition-opacity hover:text-fg focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100";
const NO_PARTICIPANT_MENTIONS: string[] = [];
const BODY_CLASSES =
  "markdown-content text-[15px] leading-relaxed text-fg break-words";

const ChatMessage = ({
  message,
  aiParticipants = [],
  participantMentions = NO_PARTICIPANT_MENTIONS,
  quotedMessage,
  isContinuation = false,
  onReply,
  onJumpToMessage,
  isHighlighted = false,
  isForReader = false,
  isFirstUnread = false,
  isFoldable = false,
}: ChatMessageProps) => {
  const { senderName, senderEmoji, voiceKey } = useAIMetadata(
    message,
    aiParticipants,
  );
  const isAI = message.senderType === "ai";
  const voice = useVoiceStyle(voiceKey);

  if (message.senderType === "system") {
    return <SystemMessage content={message.content} />;
  }

  const jumpToQuote =
    quotedMessage && onJumpToMessage
      ? () => onJumpToMessage(quotedMessage.id)
      : undefined;
  const time = formatMessageTime(message.timestamp);
  const body = (
    <div className={BODY_CLASSES}>
      <MessageMarkdown
        content={message.content}
        aiParticipants={aiParticipants}
        participantMentions={participantMentions}
      />
    </div>
  );

  return (
    <>
      {isFirstUnread && (
        <div className="unread-divider" role="separator">
          New since you scrolled up
        </div>
      )}
      <article
        id={messageElementId(message.id)}
        // Focusable so a tap on touch screens reveals the reply button
        tabIndex={onReply ? -1 : undefined}
        className={`group relative flex gap-3 px-4 sm:px-6 transition-colors animate-rise-in focus:outline-none ${
          isAI ? "hover-voice" : "hover:bg-surface/60"
        } ${isContinuation ? "pt-1.5 pb-0.5" : "pt-5 pb-0.5"} ${
          isHighlighted ? "message-flash" : ""
        } ${isForReader ? "for-reader" : ""}`}
        style={voice}
      >
        {onReply && (
          <button
            type="button"
            className={REPLY_BUTTON_CLASSES}
            onClick={() => onReply(message)}
            aria-label={`Reply to ${senderName}`}
            title="Reply"
          >
            <Icon name="reply" className="h-4 w-4" />
          </button>
        )}

        <div className="w-9 shrink-0">
          {isContinuation ? (
            <time className="block pt-1 text-right text-[10px] leading-5 text-faint opacity-0 transition-opacity group-hover:opacity-100">
              {time}
            </time>
          ) : (
            <MessageAvatar isAI={isAI} emoji={senderEmoji} name={senderName} />
          )}
        </div>

        <div className="min-w-0 max-w-[72ch] flex-1">
          {isForReader && <span className="sr-only">Addressed to you. </span>}
          {!isContinuation && (
            <header className="mb-0.5 flex items-baseline gap-2">
              <span
                className={`truncate font-display text-[15px] font-semibold ${
                  isAI ? "text-voice" : "text-fg"
                }`}
              >
                {senderName}
              </span>
              <time className="shrink-0 text-xs text-faint">{time}</time>
            </header>
          )}

          {message.replyToMessageId && (
            <ReplyQuote
              quotedMessage={quotedMessage}
              fallbackSender={message.replyToSender}
              fallbackExcerpt={message.replyToExcerpt}
              voiceKey={
                quotedMessage &&
                getMessageVoiceKey(quotedMessage, aiParticipants)
              }
              onJump={jumpToQuote}
            />
          )}

          {isFoldable && isAI ? (
            <CollapsibleBody>{body}</CollapsibleBody>
          ) : (
            body
          )}
        </div>
      </article>
    </>
  );
};

// Rows only re-render when their own props change, not on every new message
export default memo(ChatMessage);
