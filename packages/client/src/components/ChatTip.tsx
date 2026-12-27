/**
 * ChatTip - a small note above the composer, pointing into it, that says what
 * @Chat is for. Not a dialog: it takes no focus and blocks nothing.
 */

import type { KeyboardEvent } from "react";
import { CHAT_ASSISTANT_MENTION } from "@/config/chatAssistantMention";

interface ChatTipProps {
  /** Lets the composer name the tip as its description */
  id: string;
  onDismiss: () => void;
}

const ChatTip = ({ id, onDismiss }: ChatTipProps) => {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") onDismiss();
  };

  return (
    <aside
      className="chat-tip"
      aria-label={`About @${CHAT_ASSISTANT_MENTION.alias}`}
      onKeyDown={handleKeyDown}
    >
      <span className="text-lg leading-6" aria-hidden="true">
        {CHAT_ASSISTANT_MENTION.emoji}
      </span>
      <p id={id} className="min-w-0 flex-1">
        <strong>@{CHAT_ASSISTANT_MENTION.alias}</strong> is this room&apos;s
        helper. Mention it to ask about this app&apos;s code, search the web or
        file a GitHub issue.
      </p>
      <button type="button" className="chat-tip-button" onClick={onDismiss}>
        Got it
      </button>
    </aside>
  );
};

export default ChatTip;
