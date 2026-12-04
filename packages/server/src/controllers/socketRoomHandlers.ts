import type { Socket } from "socket.io";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { TopicChangePayload } from "@/types.js";
import { buildRoomSnapshot } from "./roomSnapshot.js";
import { runGuarded, withJoinedUser } from "./socketGuards.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { announceDeparture } from "./socketJoinHandler.js";
import { validateTopic } from "./socketValidation.js";

export const handleTopicChange = (
  context: SocketHandlerContext,
  socket: Socket,
  data: TopicChangePayload,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "handling topic change", userMessage: "Failed to change topic" },
    (user) => {
      const topicValidation = validateTopic(data?.topic);
      if (!topicValidation.valid) {
        socket.emit(SOCKET_EVENTS.ERROR, { message: topicValidation.message });
        return;
      }

      const newTopic = topicValidation.value;
      const updated = context.roomManager.updateRoomTopic(
        user.roomId,
        newTopic,
        user.username,
      );
      if (!updated) {
        socket.emit(SOCKET_EVENTS.ERROR, { message: "Failed to update topic" });
        return;
      }

      context.chatOrchestrator.changeTopic(
        newTopic,
        user.username,
        user.roomId,
      );
      console.info(
        `${user.username} changed topic in ${user.roomId} to: ${newTopic}`,
      );
    },
  );

export const handleGetRoomInfo = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  withJoinedUser(
    context,
    socket,
    { action: "getting room info", userMessage: "Failed to get room info" },
    ({ roomId }) => {
      const room = context.roomManager.getRoom(roomId);
      socket.emit(SOCKET_EVENTS.ROOM_INFO, {
        ...buildRoomSnapshot(context, roomId),
        room: room && { id: room.id, name: room.name, topic: room.topic },
      });
    },
  );

export const handleDisconnect = (
  context: SocketHandlerContext,
  socket: Socket,
): Promise<void> =>
  runGuarded(socket, { action: "handling disconnect" }, () => {
    const user = context.connectedUsers.get(socket.id);
    if (user) {
      announceDeparture(context, socket, user);
      console.info(`${user.username} disconnected from room ${user.roomId}`);
    }

    context.roomManager.cleanup(socket.id);
    context.connectedUsers.delete(socket.id);
    context.metricsService.updateActiveUsers(context.connectedUsers.size);
    context.metricsService.updateActiveRooms(
      context.roomManager.getStats().totalRooms,
    );
  });
