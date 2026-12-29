/**
 * Room Manager - Manages chat rooms and participants
 */

import { DEFAULT_ROOM_ID, isPrivateRoomId } from "@ai-chat/ai-configs";

import { MAX_ROOM_PARTICIPANTS } from "@/config/serverConfig.js";
import type {
  RoomData,
  RoomParticipant,
  RoomStats,
  RoomSummary,
  RoomUserData,
} from "@/types.js";

const makeRoom = (roomId: string): RoomData => ({
  id: roomId,
  name: `Room ${roomId}`,
  topic: "General discussion",
  participants: new Map(),
  createdAt: Date.now(),
  maxParticipants: MAX_ROOM_PARTICIPANTS,
  isActive: true,
});

/**
 * Manages chat rooms and their participants. A room exists while someone is
 * in it; the main room, once joined, stays.
 */
export class RoomManager {
  private rooms = new Map<string, RoomData>();
  /** Socket id -> the one room it is in */
  private userRooms = new Map<string, string>();

  getRoom(roomId: string): RoomData | null {
    return this.rooms.get(roomId) ?? null;
  }

  /**
   * Move a socket into a room, creating the room if needed. Returns the room,
   * or null when it is full, in which case the socket stays where it was.
   */
  joinRoom(
    socketId: string,
    roomId: string,
    userData: RoomUserData,
  ): RoomData | null {
    const room = this.getRoom(roomId) ?? makeRoom(roomId);
    // Already in this room (a double click, a reconnect): refresh the entry.
    // Leaving first would delete the room when this socket is alone in it,
    // and the participant would be written to an object nothing points at.
    if (this.userRooms.get(socketId) !== roomId) {
      if (room.participants.size >= room.maxParticipants) return null;
      this.leaveCurrentRoom(socketId);
      this.rooms.set(roomId, room);
      this.userRooms.set(socketId, roomId);
    }

    room.participants.set(socketId, {
      ...userData,
      socketId,
      joinedAt: Date.now(),
    });
    return room;
  }

  /** Take a socket out of its room. Returns that room's id, or null. */
  leaveCurrentRoom(socketId: string): string | null {
    const roomId = this.userRooms.get(socketId);
    if (!roomId) return null;

    this.userRooms.delete(socketId);
    const room = this.getRoom(roomId);
    room?.participants.delete(socketId);
    if (room?.participants.size === 0 && roomId !== DEFAULT_ROOM_ID) {
      this.rooms.delete(roomId);
    }
    return roomId;
  }

  getRoomParticipants(roomId: string): RoomParticipant[] {
    return [...(this.getRoom(roomId)?.participants.values() ?? [])];
  }

  /**
   * Rooms anyone may know about. A private room's id names its owner and is
   * all it takes to ask for the room, so it is never listed.
   */
  getRoomList(): RoomSummary[] {
    return [...this.rooms.values()]
      .filter(({ id }) => !isPrivateRoomId(id))
      .map((room) => ({
        id: room.id,
        name: room.name,
        topic: room.topic,
        participantCount: room.participants.size,
        maxParticipants: room.maxParticipants,
        createdAt: room.createdAt,
        isActive: room.isActive,
      }));
  }

  getStats(): RoomStats {
    const rooms = [...this.rooms.values()];
    const totalRooms = rooms.length;
    const totalParticipants = rooms.reduce(
      (sum, room) => sum + room.participants.size,
      0,
    );

    return {
      totalRooms,
      activeRooms: rooms.filter((room) => room.isActive).length,
      totalParticipants,
      avgParticipantsPerRoom:
        totalRooms > 0 ? totalParticipants / totalRooms : 0,
    };
  }
}
