import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { DASHBOARD_ROOM_ID } from "@/config/serverConfig.js";
import { transformAIServicesToParticipants } from "@/utils/aiServiceUtils.js";
import { runGuarded } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

/**
 * Dashboard events need no join, so any connected socket can send them with
 * any payload: each handler is guarded and reads its payload as `unknown`.
 */
export const registerDashboardEvents = (
  { chatOrchestrator, metricsService }: SocketHandlerContext,
  socket: Socket,
): void => {
  const on = (
    event: string,
    action: string,
    handler: (data: unknown) => void,
  ) =>
    socket.on(event, (data: unknown) =>
      runGuarded(socket, { action }, () => handler(data)),
    );
  const sendMetrics = () =>
    socket.emit(
      SOCKET_EVENTS.METRICS_UPDATE,
      metricsService.getDetailedMetrics(),
    );
  const sendAIParticipants = () =>
    socket.emit(
      SOCKET_EVENTS.AI_PARTICIPANTS,
      transformAIServicesToParticipants(chatOrchestrator.aiServices),
    );

  on(SOCKET_EVENTS.JOIN_DASHBOARD, "joining the dashboard", () => {
    socket.join(DASHBOARD_ROOM_ID);
    sendMetrics();
    sendAIParticipants();
  });
  on(SOCKET_EVENTS.GET_METRICS, "getting metrics", sendMetrics);
  on(
    SOCKET_EVENTS.GET_AI_PARTICIPANTS,
    "getting AI participants",
    sendAIParticipants,
  );
  on(SOCKET_EVENTS.GET_METRICS_HISTORY, "getting metrics history", (data) => {
    const duration = (data as { duration?: unknown } | null)?.duration;
    socket.emit(
      SOCKET_EVENTS.METRICS_HISTORY,
      metricsService.getMetricsHistory(
        typeof duration === "number" ? duration : undefined,
      ),
    );
  });
};
