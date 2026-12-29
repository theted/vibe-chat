import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import {
  handleClearRoom,
  handleGetLastPrompt,
} from "./socketCommandHandlers.js";
import { makeFakeContext, makeFakeSocket } from "./socketTestUtils.js";

const PRIVATE_ROOM = "private:ada:claude";

/** Ada in a room, with what the orchestrator and history are asked to clear. */
const makeContext = (roomId = "default") => {
  const clearedRooms: string[] = [];
  const clearedHistory: string[] = [];
  const { context, broadcasts } = makeFakeContext({
    members: {
      clearRoom: (room: string) => clearedRooms.push(room),
      getLatestPrompt: (room: string) =>
        room === "default"
          ? {
              roomId: room,
              aiId: "claude",
              aiName: "Claude",
              reply: "Hi Ada.",
              messages: [{ role: "system", content: "Be brief." }],
              createdAt: 1,
            }
          : null,
    },
  });
  context.connectedUsers.set("socket-1", {
    username: "Ada",
    roomId,
    joinedAt: 0,
  });
  context.messageHistory.clearRoom = async (room = "") => {
    clearedHistory.push(room);
  };
  return { context, clearedRooms, clearedHistory, broadcasts };
};

describe("handleClearRoom", () => {
  it("clears the room's context and history and tells everyone who did it", async () => {
    const { context, clearedRooms, clearedHistory, broadcasts } = makeContext();
    const socket = makeFakeSocket();

    await handleClearRoom(context, socket);

    expect(clearedRooms).toEqual(["default"]);
    expect(clearedHistory).toEqual(["default"]);
    expect(socket.sent).toEqual([]);
    expect(broadcasts).toHaveLength(1);
    // Guests reading the main room through the preview are told too
    expect(broadcasts[0]).toMatchObject({
      rooms: ["default", PREVIEW_ROOM_ID],
      event: SOCKET_EVENTS.ROOM_CLEARED,
      payload: { roomId: "default", by: "Ada" },
    });
  });

  it("keeps a private room's clear out of the preview", async () => {
    const { context, broadcasts } = makeContext(PRIVATE_ROOM);

    await handleClearRoom(context, makeFakeSocket());

    expect(broadcasts[0].rooms).toEqual([PRIVATE_ROOM]);
  });

  it("clears nothing and says so when the stored history can't be deleted", async () => {
    const { context, clearedRooms, broadcasts } = makeContext();
    context.messageHistory.clearRoom = async () => {
      throw new Error("Redis is down");
    };
    const socket = makeFakeSocket();

    await handleClearRoom(context, socket);

    expect(clearedRooms).toEqual([]);
    expect(broadcasts).toEqual([]);
    expect(socket.sent).toEqual([
      {
        event: SOCKET_EVENTS.ERROR,
        payload: { message: "Failed to clear the chat" },
      },
    ]);
  });

  it("refuses a second clear in the same room during the cooldown", async () => {
    const { context, clearedRooms } = makeContext();
    const socket = makeFakeSocket();

    await handleClearRoom(context, socket);
    await handleClearRoom(context, socket);

    expect(clearedRooms).toEqual(["default"]);
    expect(socket.sent).toHaveLength(1);
    expect(socket.sent[0].event).toBe(SOCKET_EVENTS.ERROR);
    expect((socket.sent[0].payload as { message: string }).message).toMatch(
      /cleared moments ago/,
    );
  });

  it("ignores a socket that hasn't joined a room", async () => {
    const { context, clearedRooms } = makeContext();
    const socket = makeFakeSocket("stranger");

    await handleClearRoom(context, socket);

    expect(clearedRooms).toEqual([]);
    expect(socket.sent[0].event).toBe(SOCKET_EVENTS.ERROR);
  });
});

describe("handleGetLastPrompt", () => {
  it("sends the room's latest prompt to the asker only", () => {
    const { context, broadcasts } = makeContext();
    const socket = makeFakeSocket();

    handleGetLastPrompt(context, socket);

    expect(broadcasts).toEqual([]);
    expect(socket.sent).toHaveLength(1);
    expect(socket.sent[0]).toMatchObject({
      event: SOCKET_EVENTS.LAST_PROMPT,
      payload: {
        roomId: "default",
        prompt: { aiName: "Claude", reply: "Hi Ada." },
      },
    });
  });

  it("answers with no prompt when none is on record", () => {
    const { context } = makeContext(PRIVATE_ROOM);
    const socket = makeFakeSocket();

    handleGetLastPrompt(context, socket);

    expect(socket.sent[0].payload).toEqual({
      roomId: PRIVATE_ROOM,
      prompt: null,
    });
  });
});
