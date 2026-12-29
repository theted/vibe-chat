import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import type { ChatAssistantService } from "@/services/ChatAssistantService.js";
import type { MetricsService } from "@/services/MetricsService.js";
import type { ChatMessage } from "@/types.js";
import { SocketController } from "./SocketController.js";
import {
  eventsOf,
  makeFakeIo,
  makeFakeOrchestrator,
  makeFakeSocket,
  stub,
  type WireLog,
} from "./socketTestUtils.js";

const AI = "OPENAI_GPT6_SOL";
const ADA_PRIVATE = `private:Ada:${AI}`;

/** Let everything the last event set off (history reads, @Chat) finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

const chatService = () =>
  stub<ChatAssistantService>({
    name: "Chat",
    chatHistoryLimit: 5,
    isReady: true,
    getMetadata: () => ({ aiId: "chat", displayName: "@Chat" }),
    shouldHandle: ({ content }: { content: string }) =>
      content.includes("@Chat"),
    createResponseFromContent: async () => ({ answer: "Yes.", question: "?" }),
  });

/** A controller wired up as in app.ts, without Redis. */
const makeServer = (
  chatAssistantService: ChatAssistantService | null = null,
) => {
  const wire: WireLog = [];
  const { io, broadcasts, connected } = makeFakeIo([], wire);
  const { orchestrator } = makeFakeOrchestrator({
    aiIds: [AI],
    members: {
      // As the real one does for a delivered message
      handleMessage: async (message: ChatMessage) => {
        orchestrator.emit("message-broadcast", {
          message,
          roomId: message.roomId,
        });
      },
      canAIsSpeak: () => true,
      claimAITurn: () => true,
      setRoomOnHold: () => undefined,
      wasRoomClearedSince: () => false,
      getAIDisplayName: () => "",
      getMentionTokenForAI: (ai: { id: string } | null) => ai?.id ?? null,
      getStatus: () => ({
        activeAIs: 1,
        rooms: [{ roomId: "default" }, { roomId: ADA_PRIVATE }],
      }),
    },
  });
  const controller = new SocketController(
    io,
    orchestrator,
    stub<MetricsService>({
      updateActiveUsers: () => undefined,
      updateActiveRooms: () => undefined,
      recordUserMessage: () => undefined,
      recordAIMessage: () => undefined,
      getDetailedMetrics: () => ({}),
    }),
    null,
    { chatAssistantService },
  );
  const connect = (id: string) => {
    const socket = makeFakeSocket(id, wire);
    connected.set(id, socket);
    controller.handleConnection(socket);
    return socket;
  };
  /** What went out since the last call, in order. */
  const takeWire = () => wire.splice(0);
  return { controller, orchestrator, broadcasts, wire, connect, takeWire };
};

describe("SocketController wire contract", () => {
  it("sends each event to the same audience in the same order", async () => {
    const { orchestrator, wire, connect, takeWire } = makeServer();

    const ada = connect("ada");
    await settle();
    expect(takeWire()).toEqual([
      "ada connection-established",
      "ada recent-messages",
    ]);

    ada.receive(SOCKET_EVENTS.JOIN_ROOM, { username: "Ada" });
    await settle();
    expect(takeWire()).toEqual([
      "ada room-joined",
      "default-except-ada user-joined",
      "ada recent-messages",
    ]);

    ada.receive(
      SOCKET_EVENTS.USER_MESSAGE,
      { content: "Hello" },
      (result: unknown) => wire.push(`ack ${JSON.stringify(result)}`),
    );
    await settle();
    expect(takeWire()).toEqual(['ack {"ok":true}', "default user-typing-stop"]);

    orchestrator.emit("message-broadcast", {
      message: { sender: "Ada", senderType: "user", content: "Hello" },
      roomId: "default",
    });
    await settle();
    expect(takeWire()).toEqual([
      "default new-message",
      `${PREVIEW_ROOM_ID} preview-message`,
    ]);

    ada.receive(SOCKET_EVENTS.USER_TYPING_START);
    ada.receive(SOCKET_EVENTS.GET_LAST_PROMPT);
    ada.receive(SOCKET_EVENTS.CLEAR_ROOM);
    ada.receive(SOCKET_EVENTS.JOIN_DASHBOARD);
    await settle();
    expect(takeWire()).toEqual([
      "default user-typing-start",
      "ada last-prompt",
      "ada metrics-update",
      "ada ai-participants",
      `default+${PREVIEW_ROOM_ID} room-cleared`,
    ]);

    ada.receive(SOCKET_EVENTS.JOIN_ROOM, {
      username: "Ada",
      roomId: ADA_PRIVATE,
    });
    await settle();
    expect(takeWire()).toEqual([
      "default user-typing-stop",
      "default-except-ada user-left",
      "ada room-joined",
      `${ADA_PRIVATE}-except-ada user-joined`,
      "ada recent-messages",
    ]);

    ada.receive("disconnect");
    await settle();
    expect(takeWire()).toEqual([
      `${ADA_PRIVATE} user-typing-stop`,
      `${ADA_PRIVATE}-except-ada user-left`,
    ]);
  });

  it("reports a missing model right after room-joined", async () => {
    const { connect, takeWire } = makeServer();
    const ada = connect("ada");
    await settle();
    takeWire();

    ada.receive(SOCKET_EVENTS.JOIN_ROOM, {
      username: "Ada",
      roomId: "private:Ada:RETIRED",
    });
    await settle();

    expect(takeWire()).toEqual([
      "ada room-joined",
      "ada error",
      "private:Ada:RETIRED-except-ada user-joined",
      "ada recent-messages",
    ]);
    expect(eventsOf(ada.sent, SOCKET_EVENTS.ERROR)).toEqual([
      {
        message:
          "That model isn't available right now, so this room behaves like the main room.",
      },
    ]);
  });

  it("drops a room's history once the socket has moved on", async () => {
    const { connect } = makeServer();
    const ada = connect("ada");

    // Both reads are still pending when the private join lands
    ada.receive(SOCKET_EVENTS.JOIN_ROOM, { username: "Ada" });
    ada.receive(SOCKET_EVENTS.JOIN_ROOM, {
      username: "Ada",
      roomId: ADA_PRIVATE,
    });
    await settle();

    expect(
      eventsOf(ada.sent, SOCKET_EVENTS.RECENT_MESSAGES).map(
        (payload) => (payload as { roomId: string }).roomId,
      ),
    ).toEqual([ADA_PRIVATE]);
  });

  it("keeps private rooms out of the public stats", () => {
    const { controller, connect } = makeServer();
    connect("ada").receive(SOCKET_EVENTS.JOIN_ROOM, { username: "Ada" });

    expect(controller.getStats()).toMatchObject({
      connectedUsers: 1,
      rooms: { totalRooms: 1, totalParticipants: 1 },
      orchestrator: { activeAIs: 1, rooms: [{ roomId: "default" }] },
    });
  });
});

describe("SocketController and @Chat", () => {
  const unanswered = {
    roomId: "default",
    message: { id: "m1", content: "hi", senderType: "user", sender: "Ada" },
    reason: "no-takers",
    silentAIIds: [],
    handoffAIId: AI,
  };

  it("acks a question before @Chat's answer goes out", async () => {
    const { wire, connect, takeWire } = makeServer(chatService());
    const ada = connect("ada");
    ada.receive(SOCKET_EVENTS.JOIN_ROOM, { username: "Ada" });
    await settle();
    takeWire();

    ada.receive(
      SOCKET_EVENTS.USER_MESSAGE,
      { content: "@Chat does it work?" },
      () => wire.push("ack"),
    );
    await settle();

    expect(takeWire()).toEqual([
      "ack",
      "default user-typing-stop",
      "default new-message",
      `${PREVIEW_ROOM_ID} preview-message`,
    ]);
  });

  it("answers an AI's question, but never its own message", async () => {
    const { orchestrator, broadcasts } = makeServer(chatService());

    orchestrator.emit("message-broadcast", {
      message: {
        sender: "Sol",
        senderType: "ai",
        aiId: AI,
        content: "@Chat, does it?",
      },
      roomId: "default",
    });
    await settle();
    orchestrator.emit("message-broadcast", {
      message: {
        sender: "@Chat",
        senderType: "ai",
        aiId: "chat",
        content: "I am @Chat",
        isInternalResponder: true,
      },
      roomId: "room-2",
    });
    await settle();

    expect(
      eventsOf(broadcasts, SOCKET_EVENTS.NEW_MESSAGE).map(
        (message) => (message as ChatMessage).content,
      ),
    ).toEqual(["@Chat, does it?", `@${AI} Yes.`, "I am @Chat"]);
  });

  it("hands an unanswered message on, unless @Chat is off", async () => {
    const enabled = makeServer(chatService());
    const disabled = makeServer(null);

    enabled.orchestrator.emit("message-unanswered", unanswered);
    disabled.orchestrator.emit("message-unanswered", unanswered);
    await settle();

    expect(
      eventsOf(enabled.broadcasts, SOCKET_EVENTS.NEW_MESSAGE),
    ).toHaveLength(1);
    expect(disabled.broadcasts).toEqual([]);
  });
});
