/**
 * ChatHeader - wordmark, room topic, connection state and the header actions
 * (join as guest, participants drawer below lg, settings).
 */

import { ACCENT_BUTTON_CLASSES } from "./buttonStyles";
import Icon from "./Icon";
import LogoMark from "./LogoMark";

const ICON_BUTTON_CLASSES =
  "flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg";

interface ChatHeaderProps {
  topic?: string;
  isConnected: boolean;
  isAuthenticated: boolean;
  onLoginOpen: () => void;
  onSettingsOpen: () => void;
  /** Opens the participants drawer on screens without the sidebar */
  onParticipantsOpen: () => void;
  participantCount: number;
}

const ChatHeader = ({
  topic,
  isConnected,
  isAuthenticated,
  onLoginOpen,
  onSettingsOpen,
  onParticipantsOpen,
  participantCount,
}: ChatHeaderProps) => (
  <header className="flex h-16 shrink-0 items-center gap-4 px-4 sm:px-6">
    <div className="flex min-w-0 flex-1 items-center gap-3.5">
      <h1 className="wordmark flex shrink-0 items-center gap-2.5 text-xl">
        <LogoMark />
        Vibe chat
      </h1>
      {/* The server tracks a room topic and /topic changes it */}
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
      {!isConnected && (
        <span
          className="mr-1 flex items-center gap-1.5 text-xs text-danger"
          role="status"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-danger" />
          Reconnecting
        </span>
      )}
      {/* Phones have no room for it, and the join bar is always in view */}
      {!isAuthenticated && (
        <button
          type="button"
          onClick={onLoginOpen}
          className={`${ACCENT_BUTTON_CLASSES} hidden h-9 items-center gap-1.5 px-3 sm:flex`}
          aria-label="Log in to chat"
        >
          <Icon name="login" className="h-4 w-4" />
          <span>Join chat</span>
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

export default ChatHeader;
