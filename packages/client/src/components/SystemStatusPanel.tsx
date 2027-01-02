/**
 * SystemStatusPanel - whether the socket, the models and the metrics are up,
 * and which release the server runs since when.
 */

import {
  DASHBOARD_STYLES,
  METRICS_REFRESH_INTERVAL_MS,
} from "@/config/dashboard";
import { formatDateTime, formatTime } from "@/utils/formatters";
import StatusCard from "./StatusCard";
import type { DashboardMetrics } from "@/types";

const METRICS_REFRESH_INTERVAL_S = METRICS_REFRESH_INTERVAL_MS / 1000;

interface SystemStatusPanelProps {
  isConnected: boolean;
  activeModelCount: number;
  metrics: DashboardMetrics;
}

const SystemStatusPanel = ({
  isConnected,
  activeModelCount,
  metrics: { timestamp, deployedAt, version },
}: SystemStatusPanelProps) => (
  <div className={`${DASHBOARD_STYLES.panel} divide-y divide-line`}>
    <StatusCard
      title="Live connection"
      subtitle="WebSocket to the chat server"
      statusText={isConnected ? "Connected" : "Reconnecting"}
      tone={isConnected ? "ok" : "down"}
    />
    <StatusCard
      title="Models"
      subtitle="Enabled and able to answer"
      statusText={`${activeModelCount} enabled`}
      tone={activeModelCount > 0 ? "ok" : "warn"}
    />
    <StatusCard
      title="Metrics"
      subtitle={`Refreshed every ${METRICS_REFRESH_INTERVAL_S} seconds`}
      statusText={formatTime(timestamp)}
      tone={isConnected ? "ok" : "warn"}
    />
    <StatusCard
      title="Last deployed"
      subtitle={version ? `Release ${version}` : "Server deploy time"}
      statusText={deployedAt ? formatDateTime(deployedAt) : "Unknown"}
      tone={deployedAt ? "ok" : "warn"}
    />
  </div>
);

export default SystemStatusPanel;
