/**
 * Dashboard Component - Real-time metrics display (layout & composition;
 * socket wiring lives in useDashboardMetrics)
 */

import { useDashboardMetrics } from "@/hooks/useDashboardMetrics";
import {
  DASHBOARD_STYLES as styles,
  resolveActivityLevel,
} from "@/config/dashboard";
import { formatUptime, getPercentage } from "@/utils/formatters";
import DashboardHeader from "./DashboardHeader";
import DashboardSection from "./DashboardSection";
import EnabledParticipantsPanel from "./EnabledParticipantsPanel";
import ErrorLogsPanel from "./ErrorLogsPanel";
import MessageMixBar from "./MessageMixBar";
import MetricCard from "./MetricCard";
import ProviderStatsTable from "./ProviderStatsTable";
import SystemStatusPanel from "./SystemStatusPanel";
import type { DashboardMetrics } from "@/types";

const getMetricCards = (metrics: DashboardMetrics) => {
  const shareOfTotal = (count: number) =>
    `${getPercentage(count, metrics.totalMessages)}% of total`;

  return [
    { title: "Messages", value: metrics.totalMessages, subtitle: "All time" },
    {
      title: "From AI",
      value: metrics.totalAIMessages,
      subtitle: shareOfTotal(metrics.totalAIMessages),
    },
    {
      title: "From people",
      value: metrics.totalUserMessages,
      subtitle: shareOfTotal(metrics.totalUserMessages),
    },
    {
      title: "Per minute",
      value: metrics.messagesPerMinute,
      subtitle: "Current rate",
    },
    {
      title: "People online",
      value: metrics.activeUsers,
      subtitle: "Right now",
    },
    {
      title: "Uptime",
      value: formatUptime(metrics.uptime),
      subtitle: "Since last restart",
    },
  ];
};

const Dashboard = () => {
  const { metrics, connectionStatus, aiParticipants } = useDashboardMetrics();
  const activityLevel = resolveActivityLevel(metrics.messagesPerMinute);
  const activeModels = aiParticipants.filter(
    ({ status }) => status === "active",
  );
  const aiToUserRatio =
    metrics.totalUserMessages > 0
      ? (metrics.totalAIMessages / metrics.totalUserMessages).toFixed(2)
      : "0";

  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <DashboardHeader
        isConnected={connectionStatus.connected}
        updatedAt={metrics.timestamp}
      />

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
        {/* 1px gaps over a line-coloured backing draw the hairlines at every breakpoint */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-3 lg:grid-cols-6">
          {getMetricCards(metrics).map((card) => (
            <MetricCard key={card.title} {...card} />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-5">
          <DashboardSection title="Message mix" className="lg:col-span-3">
            <div className={`${styles.panel} p-5`}>
              <MessageMixBar
                aiMessages={metrics.totalAIMessages}
                userMessages={metrics.totalUserMessages}
              />
              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
                <div>
                  <dt className="text-muted">AI replies per human message</dt>
                  <dd className="mt-0.5 font-display text-lg font-bold tabular-nums">
                    {aiToUserRatio}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Activity</dt>
                  <dd
                    className={`mt-0.5 font-display text-lg font-bold ${activityLevel.className}`}
                  >
                    {activityLevel.label}
                  </dd>
                </div>
              </dl>
            </div>
          </DashboardSection>

          <DashboardSection title="System" className="lg:col-span-2">
            <SystemStatusPanel
              isConnected={connectionStatus.connected}
              activeModelCount={activeModels.length}
              metrics={metrics}
            />
          </DashboardSection>
        </div>

        <DashboardSection title="Provider performance">
          <div className={`${styles.panel} px-5 py-2`}>
            <ProviderStatsTable
              providerModelStats={metrics.providerModelStats || []}
            />
          </div>
        </DashboardSection>

        <DashboardSection title="Recent AI errors">
          <ErrorLogsPanel errorLogs={metrics.errorLogs || []} />
        </DashboardSection>

        <EnabledParticipantsPanel activeModels={activeModels} />
      </main>
    </div>
  );
};

export default Dashboard;
