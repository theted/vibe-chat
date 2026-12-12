/**
 * The state of a room as a client needs it to draw the sidebar and header:
 * who is in it, which AIs are loaded, and how much AI budget is left.
 */

import type { ChatOrchestrator } from "@ai-chat/core";
import type { RoomAIStatusPayload } from "@ai-chat/ai-configs";

import type { RoomManager } from "@/managers/RoomManager.js";
import type { ActiveAIParticipant } from "@/types.js";
import {
  getPublicParticipants,
  type PublicParticipant,
} from "./roomAudience.js";
import { toAIStatusPayload } from "./roomScope.js";

export type RoomSnapshotSource = {
  chatOrchestrator: ChatOrchestrator;
  roomManager: RoomManager;
  getActiveAIParticipants: () => ActiveAIParticipant[];
};

export type RoomSnapshot = {
  roomId: string;
  participants: PublicParticipant[];
  aiParticipants: ActiveAIParticipant[];
  aiStatus: RoomAIStatusPayload;
};

export const buildRoomSnapshot = (
  {
    chatOrchestrator,
    roomManager,
    getActiveAIParticipants,
  }: RoomSnapshotSource,
  roomId: string,
): RoomSnapshot => ({
  roomId,
  participants: getPublicParticipants(roomManager, roomId),
  aiParticipants: getActiveAIParticipants(),
  aiStatus: toAIStatusPayload(chatOrchestrator.getRoomAIStatus(roomId)),
});
