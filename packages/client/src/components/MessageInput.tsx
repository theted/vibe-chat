/**
 * MessageInput Component - Input area for sending messages (textarea sizing,
 * typing signals, and mention detection are extracted hooks)
 */

import {
  useState,
  useRef,
  useEffect,
  useId,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import AISelectionDialog from "./AISelectionDialog";
import {
  ACCENT_BUTTON_CLASSES,
  ACCENT_BUTTON_DISABLED_CLASSES,
} from "./buttonStyles";
import ChatTip from "./ChatTip";
import Icon from "./Icon";
import JoinBar from "./JoinBar";
import MentionSuggestionHint from "./MentionSuggestionHint";
import ReplyingToBar from "./ReplyingToBar";
import SlashCommandHints from "./SlashCommandHints";
import { ROOM_STARTERS } from "@/config/roomStarters";
import { useAutoResizeTextarea } from "@/hooks/useAutoResizeTextarea";
import { useChatTip } from "@/hooks/useChatTip";
import { useMentionDetection } from "@/hooks/useMentionDetection";
import { useTypingSignal } from "@/hooks/useTypingSignal";
import { applyMentionSuggestion } from "@/utils/mentionSuggestions";
import { appendRestoredDraft } from "@/utils/restoredDraft";
import { matchSlashCommands } from "@/utils/slashCommands";
import {
  MESSAGE_MAX_LENGTH,
  type MentionSuggestion,
} from "@ai-chat/ai-configs";
import type { SlashCommandName } from "@/config/slashCommands";
import type { AiParticipant } from "@ai-chat/ai-configs";
import type { Message, RejectedDraft } from "@/types";

// The countdown shows for the last stretch before the server's limit
const MESSAGE_LENGTH_WARNING_THRESHOLD = MESSAGE_MAX_LENGTH - 100;
// Min height matches the send button row so a single line sits centred
const TEXTAREA_STYLE = { minHeight: "40px", maxHeight: "200px" };

/** A second pick replaces the first, but never what someone wrote. */
const placeStarter = (draft: string, starter: string): string =>
  ROOM_STARTERS.includes(draft) ? starter : appendRestoredDraft(draft, starter);

/** An object, so that picking the same opener again counts as a new pick */
export interface PickedStarter {
  content: string;
}

interface MessageInputProps {
  /** Shows the @Chat tip until it is dismissed or @Chat is mentioned */
  hasChatTip?: boolean;
  /** False when the message was refused before sending; the draft stays. */
  onSendMessage: (content: string) => boolean;
  /** A sent message the server refused, to put back in the composer */
  restoredDraft?: RejectedDraft | null;
  /** The opener picked in an empty room, to write into the composer */
  starter?: PickedStarter | null;
  disabled?: boolean;
  /** Given for a guest, who gets a bar to join with instead of the composer */
  onJoin?: () => void;
  onTypingStart?: () => void;
  onTypingStop?: () => void;
  /** The message being quote-replied to, shown above the composer */
  replyingTo?: Message | null;
  onCancelReply?: () => void;
  aiParticipants?: AiParticipant[];
  /** People in the room, so mentioning one never draws a "did you mean" */
  usernames?: string[];
}

const MessageInput = ({
  onSendMessage,
  disabled = false,
  onJoin,
  onTypingStart,
  onTypingStop,
  replyingTo = null,
  onCancelReply,
  aiParticipants,
  usernames,
  restoredDraft = null,
  starter = null,
  hasChatTip = false,
}: MessageInputProps) => {
  const [message, setMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { signalActivity, stopTyping } = useTypingSignal({
    onTypingStart,
    onTypingStop,
  });
  const {
    showAIDialog,
    mentionPosition,
    currentMention,
    detectMention,
    closeDialog,
    insertMention,
  } = useMentionDetection(textareaRef);

  useAutoResizeTextarea(textareaRef, message);

  const chatTip = useChatTip();
  const chatTipId = useId();
  const isChatTipShown = hasChatTip && !chatTip.isDismissed;

  const commandHints = matchSlashCommands(message);

  const focusComposer = () => textareaRef.current?.focus();

  const dismissChatTip = () => {
    chatTip.dismiss();
    focusComposer();
  };

  const applySuggestion = (suggestion: MentionSuggestion) => {
    setMessage((draft) => applyMentionSuggestion(draft, suggestion));
    focusComposer();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const content = message.trim();
    if (!content || disabled) return;
    // Mentions are parsed server-side from the message content. A refused
    // message (an unknown command, say) stays so it can be fixed.
    if (onSendMessage(content) === false) return;
    chatTip.noticeMessage(content);
    setMessage("");
    closeDialog();
    stopTyping();
    focusComposer();
  };

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const completeCommand = (name: SlashCommandName) => {
    setMessage(`/${name}`);
    focusComposer();
  };

  // Tab completes a half-typed command; Escape backs out of a reply, unless
  // it is closing the @mention picker
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab" && !e.shiftKey && commandHints.length > 0) {
      e.preventDefault();
      completeCommand(commandHints[0].name);
      return;
    }
    if (e.key === "Escape" && replyingTo && !showAIDialog) {
      e.preventDefault();
      onCancelReply?.();
    }
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setMessage(value);
    signalActivity(value);
    detectMention(value, e.target);
  };

  const handleAISelect = (aiName: string) => {
    const newMessage = insertMention(message, aiName);
    if (newMessage !== null) setMessage(newMessage);
    closeDialog();
  };

  // A message that didn't post comes back. Typed-over text used to win and
  // the message was lost, so it goes after the draft; text already there
  // (the same hand-back seen twice) isn't added again.
  useEffect(() => {
    if (!restoredDraft) return;
    setMessage((draft) => appendRestoredDraft(draft, restoredDraft.content));
  }, [restoredDraft]);

  useEffect(() => {
    if (!starter) return;
    setMessage((draft) => placeStarter(draft, starter.content));
    textareaRef.current?.focus();
  }, [starter]);

  // Focus on mount, and when a reply starts so you can type it right away
  const replyingToId = replyingTo?.id;
  useEffect(() => {
    textareaRef.current?.focus();
  }, [replyingToId]);

  const joinBar = onJoin && <JoinBar onJoin={onJoin} />;
  // A refused rejoin or a logout makes a guest of someone mid-sentence:
  // what they wrote stays on screen
  if (joinBar && !message) return joinBar;

  return (
    <>
      {joinBar}
      {isChatTipShown && <ChatTip id={chatTipId} onDismiss={dismissChatTip} />}
      {replyingTo && (
        <ReplyingToBar
          message={replyingTo}
          aiParticipants={aiParticipants}
          onCancel={onCancelReply}
        />
      )}
      {commandHints.length > 0 && (
        <SlashCommandHints commands={commandHints} onPick={completeCommand} />
      )}
      <MentionSuggestionHint
        draft={message}
        aiParticipants={aiParticipants}
        usernames={usernames}
        onApply={applySuggestion}
      />
      <form
        onSubmit={handleSubmit}
        className={`composer flex items-end gap-2 rounded-xl p-1.5 pl-4 ${
          disabled ? "opacity-60" : ""
        }`}
      >
        <div className="relative min-w-0 flex-1">
          <textarea
            ref={textareaRef}
            className="block w-full resize-none overflow-y-auto border-0 bg-transparent px-0 py-2 text-[15px] leading-relaxed text-fg placeholder:text-faint focus:ring-0 focus:outline-none no-scrollbar disabled:cursor-not-allowed"
            value={message}
            onChange={handleChange}
            onKeyPress={handleKeyPress}
            onKeyDown={handleKeyDown}
            placeholder="Message (@ to mention)"
            aria-label="Message"
            aria-describedby={isChatTipShown ? chatTipId : undefined}
            disabled={disabled}
            maxLength={MESSAGE_MAX_LENGTH}
            rows={1}
            style={TEXTAREA_STYLE}
          />
          {message.length > MESSAGE_LENGTH_WARNING_THRESHOLD && (
            <div className="absolute bottom-0 right-0 text-xs tabular-nums text-faint">
              {MESSAGE_MAX_LENGTH - message.length}
            </div>
          )}
        </div>
        <button
          type="submit"
          className={`${ACCENT_BUTTON_CLASSES} ${ACCENT_BUTTON_DISABLED_CLASSES} flex h-9 shrink-0 items-center gap-1.5 px-3`}
          disabled={disabled || !message.trim()}
        >
          <Icon name="send" className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>

      {showAIDialog && (
        <AISelectionDialog
          onClose={closeDialog}
          onSelect={handleAISelect}
          searchTerm={currentMention}
          position={mentionPosition}
        />
      )}
    </>
  );
};

export default MessageInput;
