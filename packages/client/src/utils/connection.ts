/**
 * What the header says about the socket. A socket that has never connected
 * has no drop reason yet: that is a first load, not a reconnect.
 */

import type { ConnectionPhase, ConnectionStatus } from "@/types";

export const getConnectionPhase = ({
  connected,
  reason,
}: ConnectionStatus): ConnectionPhase => {
  if (connected) return "connected";
  return reason ? "reconnecting" : "connecting";
};
