/**
 * MessageInput Component - Input area for sending messages (textarea sizing,
 * typing signals, and mention detection are extracted hooks)
 */

import {
  useState,
  useRef,
  useEffect,
  useMemo,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import AISelectionDialog from "./AISelectionDialog";
import ChatAssistantTip from "./ChatAssistantTip";
import Icon from "./Icon";
import MentionSuggestionHint from "./MentionSuggestionHint";
import ReplyingToBar from "./ReplyingToBar";
import SlashCommandHints from "./SlashCommandHints";
import { useAutoResizeTextarea } from "@/hooks/useAutoResizeTextarea";
import { useChatAssistantTip } from "@/hooks/useChatAssistantTip";
import { useMentionDetection } from "@/hooks/useMentionDetection";
import { useTypingSignal } from "@/hooks/useTypingSignal";
import {
  applyMentionSuggestion,
  getDraftMentionSuggestions,
  getMentionHandles,
} from "@/utils/mentionSuggestions";
import { matchSlashCommands } from "@/utils/slashCommands";
import {
  MESSAGE_MAX_LENGTH,
  type MentionSuggestion,
} from "@ai-chat/ai-configs";
import type { SlashCommandName } from "@/config/slashCommands";
import type { MessageInputProps } from "@/types";

// The countdown shows for the last stretch before the server's limit
const MESSAGE_LENGTH_WARNING_THRESHOLD = MESSAGE_MAX_LENGTH - 100;
// Min height matches the send button row so a single line sits centred
const TEXTAREA_STYLE = { minHeight: "40px", maxHeight: "200px" };

const MessageInput = ({
  onSendMessage,
  disabled = false,
  onTypingStart,
  onTypingStop,
  replyingTo = null,
  onCancelReply,
  aiParticipants,
  usernames,
  restoredDraft = null,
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

  const chatTip = useChatAssistantTip();

  useAutoResizeTextarea(textareaRef, message);

  const commandHints = matchSlashCommands(message);
  const mentionHandles = useMemo(
    () => getMentionHandles(aiParticipants, usernames),
    [aiParticipants, usernames],
  );
  const mentionSuggestions = useMemo(
    () => getDraftMentionSuggestions(message, mentionHandles),
    [message, mentionHandles],
  );

  const applySuggestion = (suggestion: MentionSuggestion) => {
    const next = applyMentionSuggestion(message, suggestion);
    setMessage(next);
    chatTip.dismissIfMentioned(next);
    textareaRef.current?.focus();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (message.trim() && !disabled) {
      // Mentions are parsed server-side from the message content. A refused
      // message (an unknown command, say) stays so it can be fixed.
      if (onSendMessage(message.trim()) === false) return;
      setMessage("");
      closeDialog();
      stopTyping();
      textareaRef.current?.focus();
    }
  };

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const completeCommand = (name: SlashCommandName) => {
    setMessage(`/${name}`);
    textareaRef.current?.focus();
  };

  // Tab completes a half-typed command; Escape dismisses the @Chat tip, then
  // backs out of a reply. The open @mention picker swallows Escape itself.
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab" && !e.shiftKey && commandHints.length > 0) {
      e.preventDefault();
      completeCommand(commandHints[0].name);
      return;
    }
    if (e.key === "Escape" && chatTip.isVisible && !showAIDialog) {
      e.preventDefault();
      chatTip.dismiss();
      return;
    }
    if (e.key === "Escape" && replyingTo && !showAIDialog) {
      e.preventDefault();
      onCancelReply?.();
    }
  };

  // The close button unmounts with the tip, so hand focus back to the
  // textarea rather than dropping it on <body>
  const dismissChatTip = () => {
    chatTip.dismiss();
    textareaRef.current?.focus();
  };

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setMessage(value);
    signalActivity(value);
    detectMention(value, e.target);
    chatTip.dismissIfMentioned(value);
  };

  const handleAISelect = (aiName: string) => {
    const newMessage = insertMention(message, aiName);
    if (newMessage !== null) {
      setMessage(newMessage);
      chatTip.dismissIfMentioned(newMessage);
    }
    closeDialog();
  };

  // A message the server refused (rate limit) comes back, unless something
  // new has been typed since
  useEffect(() => {
    if (!restoredDraft) return;
    setMessage((draft) => (draft.trim() ? draft : restoredDraft.content));
  }, [restoredDraft]);

  // Focus on mount, and when a reply starts so you can type it right away
  const replyingToId = replyingTo?.id;
  useEffect(() => {
    textareaRef.current?.focus();
  }, [replyingToId]);

  return (
    <>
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
      {mentionSuggestions.length > 0 && (
        <MentionSuggestionHint
          suggestions={mentionSuggestions}
          onApply={applySuggestion}
        />
      )}
      {chatTip.isVisible && <ChatAssistantTip onDismiss={dismissChatTip} />}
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
            onFocus={chatTip.handleInputFocus}
            placeholder="Message the room (@ to mention, / for commands)"
            aria-label="Message"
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
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-raised disabled:text-faint"
          disabled={disabled || !message.trim()}
        >
          <Icon name="send" className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>

      {showAIDialog && (
        <AISelectionDialog
          isOpen={showAIDialog}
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
