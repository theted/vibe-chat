import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import type { ChatMessage } from "@/types.js";
import { handleBroadcastMessage } from "./socketBroadcastHandler.js";
import { makeFakeContext } from "./socketTestUtils.js";

const message: ChatMessage = {
  sender: "Ada",
  content: "hello",
  senderType: "user",
};

describe("handleBroadcastMessage", () => {
  it("shows main-room messages to guests through the preview", async () => {
    const { context, broadcasts } = makeFakeContext();

    await handleBroadcastMessage(context, message, "default");

    expect(broadcasts.map(({ rooms, event }) => [rooms, event])).toEqual([
      [["default"], SOCKET_EVENTS.NEW_MESSAGE],
      [[PREVIEW_ROOM_ID], SOCKET_EVENTS.PREVIEW_MESSAGE],
    ]);
  });

  it("keeps a private room's messages out of the preview", async () => {
    const { context, broadcasts } = makeFakeContext();
    const room = "private:Ada:OPENAI_GPT6_SOL";

    await handleBroadcastMessage(context, message, room);

    expect(broadcasts.map(({ rooms, event }) => [rooms, event])).toEqual([
      [[room], SOCKET_EVENTS.NEW_MESSAGE],
    ]);
  });

  it("still delivers a message whose history write failed", async () => {
    const { context, broadcasts } = makeFakeContext();
    context.messageHistory.storeMessage = async () => {
      throw new Error("Redis is down");
    };

    await handleBroadcastMessage(context, message, "default");

    expect(broadcasts[0]?.event).toBe(SOCKET_EVENTS.NEW_MESSAGE);
  });
});
