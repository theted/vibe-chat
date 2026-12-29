/**
 * useSocket Hook - the app's shared Socket.IO connection, for components.
 *
 * Every caller gets the same object, so it is safe in effect dependencies.
 * Whoever adds a listener removes it again: subscribe with `listen`
 * (services/SocketService) inside an effect and return what it gives back.
 */

import { useEffect } from "react";
import socketService, { type ChatSocket } from "@/services/SocketService.ts";

const SOCKET: ChatSocket = {
  on: (event, callback) => socketService.on(event, callback),
  off: (event, callback) => socketService.off(event, callback),
  emit: (event, data) => socketService.emit(event, data),
  emitWithAck: (event, data, timeoutMs) =>
    socketService.emitWithAck(event, data, timeoutMs),
  restart: () => socketService.restart(),
};

/** Whether the shared socket is connected right now (for initial state). */
export const isSocketConnected = (): boolean => socketService.isConnected();

export const useSocket = (serverUrl: string): ChatSocket => {
  useEffect(() => {
    socketService.connect(serverUrl);
  }, [serverUrl]);

  return SOCKET;
};
