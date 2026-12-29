import { describe, it, beforeEach, expect } from "bun:test";

import { MAX_ROOM_PARTICIPANTS } from "@/config/serverConfig.js";
import { RoomManager } from "./RoomManager.js";

describe("RoomManager", () => {
  let roomManager: RoomManager;

  beforeEach(() => {
    roomManager = new RoomManager();
  });

  const fillRoom = (roomId: string) => {
    for (let i = 0; i < MAX_ROOM_PARTICIPANTS; i++) {
      const user = { username: `user-${i}`, joinedAt: 0 };
      roomManager.joinRoom(`socket-${i}`, roomId, user);
    }
  };

  describe("joinRoom", () => {
    it("creates room if it does not exist", () => {
      const userData = { username: "testuser", joinedAt: Date.now() };
      const room = roomManager.joinRoom("socket-1", "new-room", userData);

      expect(room).toMatchObject({
        id: "new-room",
        name: "Room new-room",
        topic: "General discussion",
        maxParticipants: MAX_ROOM_PARTICIPANTS,
        isActive: true,
      });
      expect(room!.createdAt).toBeGreaterThan(0);
      expect(room!.participants.size).toBe(1);
    });

    it("adds user to existing room", () => {
      const userData = { username: "testuser", joinedAt: Date.now() };
      const created = roomManager.joinRoom("socket-0", "test-room", userData);

      const room = roomManager.joinRoom("socket-1", "test-room", userData);

      expect(room).toBe(created);
      expect(room!.participants.size).toBe(2);
      const participant = room!.participants.get("socket-1");
      expect(participant).toBeTruthy();
      expect(participant!.username).toBe("testuser");
    });

    it("returns null when room is full", () => {
      fillRoom("full-room");
      const user = { username: "late", joinedAt: Date.now() };
      roomManager.joinRoom("late-socket", "other-room", user);

      const result = roomManager.joinRoom("late-socket", "full-room", user);

      expect(result).toBe(null);
      // Refused, so still where it was
      expect(roomManager.getRoomParticipants("other-room")).toHaveLength(1);
      expect(roomManager.leaveCurrentRoom("late-socket")).toBe("other-room");
    });

    it("removes user from previous room when joining new room", () => {
      const userData = { username: "testuser", joinedAt: Date.now() };

      roomManager.joinRoom("socket-1", "room-1", userData);
      roomManager.joinRoom("socket-1", "room-2", userData);

      const room1 = roomManager.getRoom("room-1");
      const room2 = roomManager.getRoom("room-2");

      // room-1 should be deleted (empty and not default)
      expect(room1).toBe(null);
      expect(room2).toBeTruthy();
      expect(room2!.participants.size).toBe(1);
    });

    it("preserves default room when empty", () => {
      const userData = { username: "testuser", joinedAt: Date.now() };

      roomManager.joinRoom("socket-1", "default", userData);
      roomManager.joinRoom("socket-1", "other-room", userData);

      const defaultRoom = roomManager.getRoom("default");
      expect(defaultRoom).toBeTruthy();
      expect(defaultRoom!.participants.size).toBe(0);
    });
  });

  describe("leaveCurrentRoom", () => {
    it("returns null if user not in any room", () => {
      const result = roomManager.leaveCurrentRoom("unknown-socket");
      expect(result).toBe(null);
    });

    it("removes user from room and returns room id", () => {
      const userData = { username: "testuser", joinedAt: Date.now() };
      roomManager.joinRoom("socket-1", "test-room", userData);

      const result = roomManager.leaveCurrentRoom("socket-1");

      expect(result).toBe("test-room");
      // Nothing left to leave
      expect(roomManager.leaveCurrentRoom("socket-1")).toBe(null);
    });

    it("deletes empty non-default rooms", () => {
      const userData = { username: "testuser", joinedAt: Date.now() };
      roomManager.joinRoom("socket-1", "temp-room", userData);

      roomManager.leaveCurrentRoom("socket-1");

      expect(roomManager.getRoom("temp-room")).toBe(null);
    });
  });

  describe("getRoomParticipants", () => {
    it("returns empty array for non-existent room", () => {
      const participants = roomManager.getRoomParticipants("unknown");
      expect(participants).toEqual([]);
    });

    it("returns all participants in room", () => {
      const user1 = { username: "user1", joinedAt: Date.now() };
      const user2 = { username: "user2", joinedAt: Date.now() };

      roomManager.joinRoom("socket-1", "test-room", user1);
      roomManager.joinRoom("socket-2", "test-room", user2);

      const participants = roomManager.getRoomParticipants("test-room");

      expect(participants.length).toBe(2);
      const usernames = participants.map((p) => p.username);
      expect(usernames).toContain("user1");
      expect(usernames).toContain("user2");
    });
  });

  describe("getRoomList", () => {
    it("returns empty array when no rooms", () => {
      const list = roomManager.getRoomList();
      expect(list).toEqual([]);
    });

    it("returns summary info for all rooms", () => {
      const user = { username: "user1", joinedAt: Date.now() };
      roomManager.joinRoom("socket-1", "room-1", user);
      roomManager.joinRoom("socket-2", "room-2", user);

      const list = roomManager.getRoomList();

      expect(list.length).toBe(2);

      // Served at /api/rooms: exactly these fields, never the participants
      expect(list[0]).toEqual({
        id: "room-1",
        name: "Room room-1",
        topic: "General discussion",
        participantCount: 1,
        maxParticipants: MAX_ROOM_PARTICIPANTS,
        createdAt: expect.any(Number),
        isActive: true,
      });
    });
  });

  describe("getStats", () => {
    it("returns zero stats for empty manager", () => {
      const stats = roomManager.getStats();

      expect(stats.totalRooms).toBe(0);
      expect(stats.activeRooms).toBe(0);
      expect(stats.totalParticipants).toBe(0);
      expect(stats.avgParticipantsPerRoom).toBe(0);
    });

    it("calculates correct statistics", () => {
      const user1 = { username: "user1", joinedAt: Date.now() };
      const user2 = { username: "user2", joinedAt: Date.now() };

      roomManager.joinRoom("socket-1", "room-1", user1);
      roomManager.joinRoom("socket-2", "room-1", user2);
      roomManager.joinRoom("socket-3", "room-2", user2);

      const stats = roomManager.getStats();

      expect(stats.totalRooms).toBe(2);
      expect(stats.activeRooms).toBe(2);
      expect(stats.totalParticipants).toBe(3);
      expect(stats.avgParticipantsPerRoom).toBe(1.5);
    });
  });

  describe("joining the room you are already in", () => {
    const user = { username: "Ada", joinedAt: 0 };

    it("keeps a room alive when its only participant joins again", () => {
      roomManager.joinRoom("socket-1", "private:Ada:AI", user);
      const room = roomManager.joinRoom("socket-1", "private:Ada:AI", user);

      expect(room).toBe(roomManager.getRoom("private:Ada:AI"));
      expect(roomManager.getRoomParticipants("private:Ada:AI")).toHaveLength(1);
    });

    it("is not refused by a room that is full of its own members", () => {
      fillRoom("packed");

      expect(roomManager.joinRoom("socket-1", "packed", user)).not.toBeNull();
    });
  });

  describe("getRoomList", () => {
    it("leaves private rooms out", () => {
      roomManager.joinRoom("socket-1", "default", {
        username: "Ada",
        joinedAt: 0,
      });
      roomManager.joinRoom("socket-2", "private:Bo:AI", {
        username: "Bo",
        joinedAt: 0,
      });

      expect(roomManager.getRoomList().map((room) => room.id)).toEqual([
        "default",
      ]);
    });
  });
});
