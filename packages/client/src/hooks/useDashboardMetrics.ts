/**
 * useDashboardMetrics — socket wiring for the dashboard: joins the
 * dashboard room, subscribes to metrics/participant updates, and refreshes
 * metrics on an interval while connected.
 *
 * The socket is shared with the chat, so arriving through the in-app link
 * it is already connected and no "connect" event will come: the status is
 * seeded from the socket, and the first requests go out on mount.
 */

import { useEffect, useState } from "react";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { isSocketConnected, useSocket } from "@/hooks/useSocket";
import { listen } from "@/services/SocketService";
import { SERVER_URL } from "@/constants/chat";
import {
  INITIAL_METRICS,
  METRICS_HISTORY_DURATION_MS,
  METRICS_REFRESH_INTERVAL_MS,
} from "@/config/dashboard";
import type { ConnectionStatus, DashboardMetrics } from "@/types";
import type { AiParticipant } from "@/config/aiParticipants";

export const useDashboardMetrics = () => {
  const [metrics, setMetrics] = useState<DashboardMetrics>(INITIAL_METRICS);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    () => ({ connected: isSocketConnected() }),
  );
  const [aiParticipants, setAiParticipants] = useState<AiParticipant[]>([]);

  const socket = useSocket(SERVER_URL);
  const { emit } = socket;

  useEffect(() => {
    const handleConnect = () => {
      setConnectionStatus({ connected: true });
      emit(SOCKET_EVENTS.JOIN_DASHBOARD);
      emit(SOCKET_EVENTS.GET_METRICS);
      emit(SOCKET_EVENTS.GET_METRICS_HISTORY, {
        duration: METRICS_HISTORY_DURATION_MS,
      });
      emit(SOCKET_EVENTS.GET_AI_PARTICIPANTS);
    };

    const stopListening = listen(socket, {
      connect: handleConnect,
      disconnect: () => setConnectionStatus({ connected: false }),
      [SOCKET_EVENTS.METRICS_UPDATE]: (data) =>
        setMetrics(data as DashboardMetrics),
      [SOCKET_EVENTS.AI_PARTICIPANTS]: (data) =>
        setAiParticipants(Array.isArray(data) ? data : []),
    });

    // Not connected yet: the connect handler sends these when it is. (Sent
    // now as well, Socket.IO would buffer them and send everything twice.)
    if (isSocketConnected()) handleConnect();

    return stopListening;
  }, [socket, emit]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (connectionStatus.connected) {
        emit(SOCKET_EVENTS.GET_METRICS);
      }
    }, METRICS_REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [connectionStatus.connected, emit]);

  return { metrics, connectionStatus, aiParticipants };
};
