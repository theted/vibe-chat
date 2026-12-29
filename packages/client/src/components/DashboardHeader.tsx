/**
 * DashboardHeader - wordmark, how fresh the numbers are, and the way back to
 * the chat.
 */

import { Link } from "react-router-dom";
import { STATUS_DOT_CLASSES } from "@/config/dashboard";
import { formatTime } from "@/utils/formatters";
import Icon from "./Icon";
import LogoMark from "./LogoMark";

interface DashboardHeaderProps {
  isConnected: boolean;
  /** When the metrics on show were measured, epoch ms */
  updatedAt: number;
}

const DashboardHeader = ({ isConnected, updatedAt }: DashboardHeaderProps) => (
  <header className="flex h-14 items-center gap-4 border-b border-line px-4 sm:px-6">
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Link
        to="/"
        className="wordmark flex shrink-0 items-center gap-2.5 text-xl"
      >
        <LogoMark />
        Vibe chat
      </Link>
      <h1 className="truncate text-sm text-muted">Dashboard</h1>
    </div>
    <span className="hidden text-xs text-faint sm:inline">
      Updated {formatTime(updatedAt)}
    </span>
    <span className="flex items-center gap-1.5 text-xs text-muted">
      <span
        className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT_CLASSES[isConnected ? "ok" : "down"]}`}
      />
      {isConnected ? "Live" : "Reconnecting"}
    </span>
    <Link
      to="/"
      className="flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-fg"
    >
      <Icon name="chevron-right" className="h-3.5 w-3.5 rotate-180" />
      Back to chat
    </Link>
  </header>
);

export default DashboardHeader;
