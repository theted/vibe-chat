import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { handleDisconnect } from "./socketRoomHandlers.js";
import { handleJoinRoom } from "./socketJoinHandler.js";
import {
  eventsOf,
  makeFakeContext,
  makeFakeSocket,
} from "./socketTestUtils.js";

describe("one person with two tabs in a room", () => {
  it("is listed once, and leaves only with the last tab", async () => {
    const { context } = makeFakeContext();
    const first = makeFakeSocket("tab-1");
    const second = makeFakeSocket("tab-2");

    await handleJoinRoom(context, first, { username: "Ada" });
    await handleJoinRoom(context, second, { username: "Ada" });

    const [joined] = eventsOf(second.sent, SOCKET_EVENTS.ROOM_JOINED) as [
      { participants: { username: string }[] },
    ];
    expect(joined.participants.map((p) => p.username)).toEqual(["Ada"]);

    await handleDisconnect(context, second);
    expect(eventsOf(second.relayed, SOCKET_EVENTS.USER_LEFT)).toEqual([]);

    await handleDisconnect(context, first);
    expect(eventsOf(first.relayed, SOCKET_EVENTS.USER_LEFT)).toHaveLength(1);
  });

  it("clears the typing indicator when one of two tabs leaves", async () => {
    const { context, broadcasts } = makeFakeContext();
    const first = makeFakeSocket("tab-1");
    const second = makeFakeSocket("tab-2");
    await handleJoinRoom(context, first, { username: "Ada" });
    await handleJoinRoom(context, second, { username: "Ada" });

    await handleDisconnect(context, second);

    expect(eventsOf(broadcasts, SOCKET_EVENTS.USER_TYPING_STOP)).toHaveLength(
      1,
    );
  });
});
