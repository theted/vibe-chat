/**
 * Asks the server to let this client into a room, and asks again when a
 * rejoin is refused for now.
 */

import { DEFAULT_ROOM_ID, SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { REJOIN_RETRY_DELAYS_MS } from "@/constants/chat";
import type { ChatSocket } from "@/services/SocketService";
import type { SessionStore } from "./useSessionStore";

export interface JoinRoomOptions {
  /** Private room being left for this one; its transcript seeds an empty room */
  carryHistoryFrom?: string;
  /** Moving from one room to another: the view is emptied at once */
  isRoomSwitch?: boolean;
}

interface JoinRequest {
  username: string;
  roomId: string;
  carryHistoryFrom?: string;
}

export const createRoomJoiner = (
  emit: ChatSocket["emit"],
  dispatch: SessionStore["dispatch"],
) => {
  let request: JoinRequest | null = null;
  let retryCount = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const send = (isRoomSwitch = false) => {
    if (!request) return;
    dispatch({ type: "joinRequested", roomId: request.roomId, isRoomSwitch });
    emit(SOCKET_EVENTS.JOIN_ROOM, request);
  };

  const cancelRetry = () => clearTimeout(retryTimer);

  return {
    join: (
      username: string,
      roomId = DEFAULT_ROOM_ID,
      { carryHistoryFrom, isRoomSwitch }: JoinRoomOptions = {},
    ) => {
      cancelRetry();
      retryCount = 0;
      request = {
        username,
        roomId,
        ...(carryHistoryFrom ? { carryHistoryFrom } : {}),
      };
      send(isRoomSwitch);
    },

    /**
     * Send the last request again in a while. False when the tries are used
     * up, and the refusal stands.
     */
    retryLater: (): boolean => {
      const delay = REJOIN_RETRY_DELAYS_MS[retryCount];
      if (delay === undefined) return false;
      retryCount += 1;
      dispatch({ type: "joinPostponed" });
      retryTimer = setTimeout(send, delay);
      return true;
    },

    cancelRetry,
  };
};
