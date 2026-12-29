import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import {
  MAX_ROOM_SEATS_PER_ADDRESS,
  PREVIEW_ROOM_ID,
} from "@/config/serverConfig.js";
import { handleDisconnect } from "./socketPresence.js";
import { handleJoinRoom } from "./socketJoinHandler.js";
import {
  eventsOf,
  makeFakeContext,
  makeFakeSocket,
} from "./socketTestUtils.js";

const AI = "OPENAI_GPT6_SOL";
const ADA_PRIVATE = `private:Ada:${AI}`;

const errorsOf = (socket: ReturnType<typeof makeFakeSocket>) =>
  eventsOf(socket.sent, SOCKET_EVENTS.ERROR).map(
    (payload) => (payload as { message: string }).message,
  );

describe("handleJoinRoom", () => {
  it("joins the main room when no room is named", async () => {
    const { context, connectedUsers } = makeFakeContext();
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, { username: " Ada " });

    expect(connectedUsers.get(socket.id)).toMatchObject({
      username: "Ada",
      roomId: "default",
    });
    expect([...socket.rooms]).toEqual([socket.id, "default"]);
    expect(eventsOf(socket.sent, SOCKET_EVENTS.ROOM_JOINED)).toHaveLength(1);
    expect(eventsOf(socket.relayed, SOCKET_EVENTS.USER_JOINED)).toEqual([
      expect.objectContaining({ username: "Ada" }),
    ]);
  });

  it("never sends a participant's socket id", async () => {
    const { context } = makeFakeContext();
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, { username: "Ada" });

    const [joined] = eventsOf(socket.sent, SOCKET_EVENTS.ROOM_JOINED) as [
      { participants: Record<string, unknown>[] },
    ];
    expect(joined.participants).toEqual([
      { username: "Ada", joinedAt: expect.any(Number) },
    ]);
  });

  it.each([
    ["a payload that is not an object", "join me"],
    ["no payload", undefined],
    ["a username that is not a string", { username: { $ne: "" } }],
  ])("refuses %s without throwing", async (_label, payload) => {
    const { context, connectedUsers } = makeFakeContext();
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, payload);

    expect(errorsOf(socket)).toEqual(["Username is required"]);
    expect(connectedUsers.size).toBe(0);
  });

  it.each([
    ["a list of rooms", ["default", ADA_PRIVATE]],
    ["a number", 7],
    ["the dashboard room", "dashboard"],
    ["the preview room", PREVIEW_ROOM_ID],
    ["another socket's own room", "socket-2"],
    ["an id with spaces inside", "my room"],
    ["an oversized id", "r".repeat(5000)],
    ["a private id naming no model", "private:Ada:"],
    ["a private id with a space in a model", "private:Ada:my model"],
    ["a private id with a padded owner", `private: Ada:${AI}`],
  ])("refuses %s as the room", async (_label, roomId) => {
    const { context, connectedUsers, roomManager } = makeFakeContext({
      sockets: [makeFakeSocket("socket-1"), makeFakeSocket("socket-2")],
    });
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, { username: "Ada", roomId });

    expect(errorsOf(socket)).toEqual(["That room can't be joined."]);
    expect(connectedUsers.size).toBe(0);
    expect([...socket.rooms]).toEqual([socket.id, PREVIEW_ROOM_ID]);
    expect(roomManager.getRoomList()).toEqual([]);
  });

  it("treats a padded room id as the room the orchestrator sees", async () => {
    const { context, connectedUsers } = makeFakeContext();
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, {
      username: "Ada",
      roomId: " default ",
    });

    expect(connectedUsers.get(socket.id)?.roomId).toBe("default");
    expect(socket.rooms.has(" default ")).toBe(false);
  });

  it("takes a name with a space and accents into its private room", async () => {
    const { context, connectedUsers } = makeFakeContext({ aiIds: [AI] });
    const socket = makeFakeSocket();
    const roomId = `private:Åsa Öberg:${AI}`;

    await handleJoinRoom(context, socket, {
      username: "Åsa  Öberg ",
      roomId,
    });

    expect(errorsOf(socket)).toEqual([]);
    expect(connectedUsers.get(socket.id)).toMatchObject({
      username: "Åsa Öberg",
      roomId,
    });
  });

  it("refuses a name that breaks the rule", async () => {
    const { context, connectedUsers } = makeFakeContext();
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, { username: "Ada\u200B" });

    expect(errorsOf(socket)).toEqual([
      expect.stringContaining("That name can't be used."),
    ]);
    expect(connectedUsers.size).toBe(0);
  });

  it("refuses somebody else's private room", async () => {
    const { context, connectedUsers } = makeFakeContext({ aiIds: [AI] });
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, {
      username: "Eve",
      roomId: ADA_PRIVATE,
    });

    expect(errorsOf(socket)).toEqual([
      "That private chat belongs to someone else.",
    ]);
    expect(connectedUsers.size).toBe(0);
    expect(socket.rooms.has(ADA_PRIVATE)).toBe(false);
  });

  it("lets the owner into their private room and scopes it to its AI", async () => {
    const { context, orchestratorCalls } = makeFakeContext({ aiIds: [AI] });
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, {
      username: "Ada",
      roomId: ADA_PRIVATE,
    });

    expect(errorsOf(socket)).toEqual([]);
    expect(orchestratorCalls).toContainEqual({
      method: "setRoomAllowedAIs",
      args: [ADA_PRIVATE, [AI]],
    });
    const [joined] = eventsOf(socket.sent, SOCKET_EVENTS.ROOM_JOINED) as [
      { privateAiIds: string[] },
    ];
    expect(joined.privateAiIds).toEqual([AI]);
  });

  it("leaves the previous room and tells it the user is gone", async () => {
    const { context } = makeFakeContext({ aiIds: [AI] });
    const socket = makeFakeSocket();

    await handleJoinRoom(context, socket, { username: "Ada" });
    await handleJoinRoom(context, socket, {
      username: "Ada",
      roomId: ADA_PRIVATE,
    });

    expect([...socket.rooms]).toEqual([socket.id, ADA_PRIVATE]);
    expect(eventsOf(socket.relayed, SOCKET_EVENTS.USER_LEFT)).toEqual([
      expect.objectContaining({ username: "Ada" }),
    ]);
    expect(
      socket.relayed.find(({ event }) => event === SOCKET_EVENTS.USER_LEFT)
        ?.rooms,
    ).toEqual(["default"]);
  });

  it("keeps a room alive when its only user joins it again", async () => {
    const { context, roomManager } = makeFakeContext({ aiIds: [AI] });
    const socket = makeFakeSocket();
    const join = { username: "Ada", roomId: ADA_PRIVATE };

    await handleJoinRoom(context, socket, join);
    await handleJoinRoom(context, socket, join);

    expect(roomManager.getRoomParticipants(ADA_PRIVATE)).toHaveLength(1);
    // Answered both times (the client waits for it), announced once
    expect(eventsOf(socket.sent, SOCKET_EVENTS.ROOM_JOINED)).toHaveLength(2);
    expect(eventsOf(socket.relayed, SOCKET_EVENTS.USER_JOINED)).toHaveLength(1);
    expect(eventsOf(socket.relayed, SOCKET_EVENTS.USER_LEFT)).toHaveLength(0);
  });
});

describe("handleDisconnect", () => {
  it("tells the room and clears the user's typing indicator", async () => {
    const { context, broadcasts, connectedUsers, roomManager } =
      makeFakeContext();
    const socket = makeFakeSocket();
    await handleJoinRoom(context, socket, { username: "Ada" });

    await handleDisconnect(context, socket);

    expect(eventsOf(socket.relayed, SOCKET_EVENTS.USER_LEFT)).toHaveLength(1);
    expect(eventsOf(broadcasts, SOCKET_EVENTS.USER_TYPING_STOP)).toEqual([
      { username: "Ada", roomId: "default" },
    ]);
    expect(connectedUsers.size).toBe(0);
    expect(roomManager.getRoomParticipants("default")).toEqual([]);
  });
});

describe("handleJoinRoom seats per network address", () => {
  const makeSocketAt = (id: string, address: string) => {
    const socket = makeFakeSocket(id);
    socket.handshake.address = address;
    return socket;
  };

  it("caps the seats one address holds, and only that address", async () => {
    const tabs = Array.from({ length: MAX_ROOM_SEATS_PER_ADDRESS }, (_, i) =>
      makeSocketAt(`tab-${i}`, "203.0.113.7"),
    );
    const extra = makeSocketAt("one-more", "203.0.113.7");
    const elsewhere = makeSocketAt("someone-else", "198.51.100.1");
    const { context, connectedUsers } = makeFakeContext({
      sockets: [...tabs, extra, elsewhere],
    });
    const join = (socket: ReturnType<typeof makeFakeSocket>) =>
      handleJoinRoom(context, socket, { username: socket.id });

    for (const tab of tabs) await join(tab);
    await join(extra);
    await join(elsewhere);

    expect(errorsOf(extra)).toEqual([
      "Too many people from this network are in the room.",
    ]);
    expect(connectedUsers.has("one-more")).toBe(false);
    expect(connectedUsers.has("someone-else")).toBe(true);
    // A tab already seated can still repeat its join
    await join(tabs[0]);
    expect(errorsOf(tabs[0])).toEqual([]);
  });
});
