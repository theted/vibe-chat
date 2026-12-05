/**
 * ChatHeader - wordmark, room topic, connection state and the header actions
 * (join as guest, participants drawer below lg, settings).
 */

import Icon from "./Icon";
import LogoMark from "./LogoMark";
import type { ConnectionPhase } from "@/types";

interface ConnectionNotice {
  label: string;
  textClass: string;
  dotClass: string;
}

// A first connect is routine, so only a dropped connection is shown in red
const CONNECTION_NOTICES: Record<ConnectionPhase, ConnectionNotice | null> = {
  connected: null,
  connecting: {
    label: "Connecting",
    textClass: "text-muted",
    dotClass: "bg-muted",
  },
  reconnecting: {
    label: "Reconnecting",
    textClass: "text-danger",
    dotClass: "bg-danger",
  },
};

const ICON_BUTTON_CLASSES =
  "flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg";

interface ChatHeaderProps {
  topic?: string;
  connectionPhase: ConnectionPhase;
  isAuthenticated: boolean;
  onLoginOpen: () => void;
  onSettingsOpen: () => void;
  /** Opens the participants drawer on screens without the sidebar */
  onParticipantsOpen: () => void;
  participantCount: number;
}

const ChatHeader = ({
  topic,
  connectionPhase,
  isAuthenticated,
  onLoginOpen,
  onSettingsOpen,
  onParticipantsOpen,
  participantCount,
}: ChatHeaderProps) => {
  const connectionNotice = CONNECTION_NOTICES[connectionPhase];

  return (
    <header className="flex h-16 shrink-0 items-center gap-4 px-4 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <h1 className="wordmark flex shrink-0 items-center gap-2.5 text-xl">
          <LogoMark />
          Vibe chat
        </h1>
        {/* The server's room topic; a private chat names itself in its banner */}
        {topic && (
          <>
            <span className="h-5 w-px shrink-0 bg-line" aria-hidden="true" />
            <p
              className="truncate font-display text-[15px] font-medium text-fg/85"
              title={topic}
            >
              {topic}
            </p>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {connectionNotice && (
          <span
            className={`mr-1 flex items-center gap-1.5 text-xs ${connectionNotice.textClass}`}
            role="status"
          >
            <span
              className={`h-1.5 w-1.5 animate-pulse rounded-full ${connectionNotice.dotClass}`}
            />
            {connectionNotice.label}
          </span>
        )}
        {!isAuthenticated && (
          <button
            type="button"
            onClick={onLoginOpen}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-fg transition-opacity hover:opacity-90"
            aria-label="Log in to chat"
          >
            <Icon name="login" className="h-4 w-4" />
            <span className="hidden sm:inline">Join chat</span>
          </button>
        )}
        <button
          type="button"
          onClick={onParticipantsOpen}
          className={`${ICON_BUTTON_CLASSES} w-auto gap-1.5 px-2 lg:hidden`}
          aria-label="Show people and models in the room"
        >
          <Icon name="participants" className="h-[18px] w-[18px]" />
          <span className="text-xs tabular-nums">{participantCount}</span>
        </button>
        <button
          type="button"
          onClick={onSettingsOpen}
          className={ICON_BUTTON_CLASSES}
          aria-label="Open settings menu"
          title="Settings"
        >
          <Icon name="cog" className="h-[18px] w-[18px]" />
        </button>
      </div>
    </header>
  );
};

export default ChatHeader;
