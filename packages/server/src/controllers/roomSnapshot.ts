/**
 * The state of a room as a client needs it to draw the sidebar and header:
 * who is in it, which AIs are loaded, and how much AI budget is left.
 */

import type { RoomAIStatusPayload } from "@ai-chat/ai-configs";

import type { RoomManager } from "@/managers/RoomManager.js";
import type { ActiveAIParticipant, RoomParticipant } from "@/types.js";
import { transformAIServicesToParticipants } from "@/utils/aiServiceUtils.js";
import { toAIStatusPayload } from "./roomScope.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";

/** A participant as clients see one: no socket id, which addresses a socket. */
type PublicParticipant = Pick<RoomParticipant, "username" | "joinedAt">;

type RoomSnapshot = {
  roomId: string;
  participants: PublicParticipant[];
  aiParticipants: ActiveAIParticipant[];
  aiStatus: RoomAIStatusPayload;
};

/** People are listed, not sockets: a second tab is the same person. */
const getPublicParticipants = (
  roomManager: RoomManager,
  roomId: string,
): PublicParticipant[] => {
  const byUsername = new Map(
    roomManager
      .getRoomParticipants(roomId)
      .map(({ username, joinedAt }) => [username, { username, joinedAt }]),
  );
  return [...byUsername.values()];
};

export const buildRoomSnapshot = (
  {
    chatOrchestrator,
    roomManager,
  }: Pick<SocketHandlerContext, "chatOrchestrator" | "roomManager">,
  roomId: string,
): RoomSnapshot => ({
  roomId,
  participants: getPublicParticipants(roomManager, roomId),
  aiParticipants: transformAIServicesToParticipants(
    chatOrchestrator.aiServices,
  ),
  aiStatus: toAIStatusPayload(chatOrchestrator.getRoomAIStatus(roomId)),
});
