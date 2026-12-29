/**
 * JumpToLatest - floats over the composer while the reader is scrolled up:
 * what they have missed, and the way back to the latest message.
 */

import Icon from "./Icon";
import NewMessagesPill from "./NewMessagesPill";
import type { AiParticipant } from "@/config/aiParticipants";
import type { Message } from "@/types";

interface JumpToLatestProps {
  unread: Message[];
  aiParticipants: AiParticipant[];
  username: string;
  onScrollToBottom: () => void;
}

const JumpToLatest = ({
  unread,
  aiParticipants,
  username,
  onScrollToBottom,
}: JumpToLatestProps) => (
  <div className="absolute -top-12 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 animate-fade-in">
    {unread.length > 0 && (
      <NewMessagesPill
        unread={unread}
        aiParticipants={aiParticipants}
        username={username}
      />
    )}
    <button
      type="button"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-raised text-muted shadow-lg shadow-black/20 transition-colors hover:text-fg"
      onClick={onScrollToBottom}
      aria-label="Jump to latest message"
    >
      <Icon name="arrow-down" className="h-4 w-4" />
    </button>
  </div>
);

export default JumpToLatest;
