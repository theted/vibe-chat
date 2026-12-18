import { describe, expect, it } from "bun:test";
import type { Socket } from "socket.io";

import { createRecentMessageIds } from "@/services/recentMessageIds.js";
import type { ChatMessage } from "@/types.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { handleUserMessage } from "./socketMessageHandlers.js";

type ReplyLookup = { roomId: string; messageId: string };

/**
 * Just enough of the handler context for one user message to go through:
 * the orchestrator records what it is asked to quote and what gets posted.
 */
const makeContext = () => {
  const posted: ChatMessage[] = [];
  const lookups: ReplyLookup[] = [];
  const context = {
    connectedUsers: new Map([
      ["socket-1", { username: "Ada", roomId: "default", joinedAt: 0 }],
    ]),
    rateLimiter: { check: async () => ({ allowed: true }) },
    recentMessageIds: createRecentMessageIds(),
    chatAssistant: { shouldHandle: () => false },
    metricsService: { recordUserMessage: () => {} },
    chatOrchestrator: {
      getReplyFields: (roomId: string, messageId: string) => {
        lookups.push({ roomId, messageId });
        return messageId === "known"
          ? {
              replyToMessageId: "known",
              replyToSender: "Claude",
              replyToExcerpt: "Tabs.",
            }
          : null;
      },
      addMessage: (message: ChatMessage) => posted.push(message),
    },
    io: { to: () => ({ emit: () => {} }) },
  } as unknown as SocketHandlerContext;

  return { context, posted, lookups };
};

const socket = {
  id: "socket-1",
  handshake: { headers: {}, address: "203.0.113.5" },
  emit: () => {},
} as unknown as Socket;

describe("handleUserMessage quote-replies", () => {
  it("attaches the server's snapshot of the quoted message", async () => {
    const { context, posted, lookups } = makeContext();

    await handleUserMessage(context, socket, {
      content: "Why tabs?",
      replyToMessageId: "known",
    });

    expect(lookups).toEqual([{ roomId: "default", messageId: "known" }]);
    expect(posted[0]).toMatchObject({
      content: "Why tabs?",
      replyToMessageId: "known",
      replyToSender: "Claude",
      replyToExcerpt: "Tabs.",
    });
  });

  it("posts a plain message when the quoted id isn't in the room", async () => {
    const { context, posted } = makeContext();

    await handleUserMessage(context, socket, {
      content: "Hello",
      replyToMessageId: "elsewhere",
    });

    expect(posted[0].content).toBe("Hello");
    expect(posted[0].replyToMessageId).toBeUndefined();
  });
});

describe("handleUserMessage with a malformed payload", () => {
  const collectErrors = () => {
    const errors: unknown[] = [];
    const errorSocket = {
      ...socket,
      emit: (_event: string, payload: unknown) => errors.push(payload),
    } as unknown as Socket;
    return { errors, errorSocket };
  };

  it.each([
    ["no payload", undefined],
    ["content that is not a string", { content: { length: 3 } }],
    ["blank content", { content: "   " }],
  ])("refuses %s without posting", async (_label, payload) => {
    const { context, posted } = makeContext();
    const { errors, errorSocket } = collectErrors();

    await handleUserMessage(context, errorSocket, payload as never);

    expect(posted).toEqual([]);
    expect(errors).toEqual([{ message: "Message content is required" }]);
  });

  it("measures length after trimming, like every other field", async () => {
    const { context, posted } = makeContext();

    await handleUserMessage(context, socket, {
      content: `${" ".repeat(600)}hello${" ".repeat(600)}`,
    });

    expect(posted.map((message) => message.content)).toEqual(["hello"]);
  });
});

describe("handleUserMessage acknowledgement", () => {
  const send = async (
    context: SocketHandlerContext,
    payload: unknown,
    sender: Socket = socket,
  ) => {
    const acks: unknown[] = [];
    await handleUserMessage(context, sender, payload as never, (result) =>
      acks.push(result),
    );
    return acks;
  };

  it("acknowledges a posted message once", async () => {
    const { context, posted } = makeContext();

    expect(await send(context, { content: "Hello" })).toEqual([{ ok: true }]);
    expect(posted).toHaveLength(1);
  });

  it("refuses a socket that has not rejoined after a reconnect", async () => {
    const { context, posted } = makeContext();
    const fresh = { ...socket, id: "socket-2" } as unknown as Socket;

    expect(await send(context, { content: "Hello" }, fresh)).toEqual([
      { ok: false },
    ]);
    expect(posted).toEqual([]);
  });

  it("says why it refused a message", async () => {
    const { context } = makeContext();
    const limited = {
      ...context,
      rateLimiter: {
        check: async () => ({
          allowed: false,
          remaining: 0,
          resetTime: Date.now() + 60_000,
        }),
      },
    } as unknown as SocketHandlerContext;

    expect(await send(context, { content: "  " })).toEqual([
      { ok: false, code: "INVALID_MESSAGE" },
    ]);
    expect(await send(limited, { content: "Hello" })).toEqual([
      { ok: false, code: "RATE_LIMITED" },
    ]);
  });

  it("refuses when posting throws", async () => {
    const { context } = makeContext();
    const broken = {
      ...context,
      chatOrchestrator: {
        ...context.chatOrchestrator,
        addMessage: () => {
          throw new Error("queue full");
        },
      },
    } as unknown as SocketHandlerContext;

    expect(await send(broken, { content: "Hello" })).toEqual([{ ok: false }]);
  });
});

describe("handleUserMessage resends", () => {
  const send = async (context: SocketHandlerContext, payload: unknown) => {
    const acks: unknown[] = [];
    await handleUserMessage(context, socket, payload as never, (result) =>
      acks.push(result),
    );
    return acks;
  };

  it("posts a message sent twice under one id once, and acks both", async () => {
    const { context, posted } = makeContext();
    const payload = { content: "Hello", clientMessageId: "m1" };

    expect(await send(context, payload)).toEqual([{ ok: true }]);
    expect(await send(context, payload)).toEqual([{ ok: true }]);
    expect(posted).toHaveLength(1);
  });

  it("posts a resend whose first try was refused", async () => {
    const { context, posted } = makeContext();
    const limited = {
      ...context,
      rateLimiter: {
        check: async () => ({ allowed: false, remaining: 0, resetTime: 0 }),
      },
    } as unknown as SocketHandlerContext;
    const payload = { content: "Hello", clientMessageId: "m1" };

    expect(await send(limited, payload)).toEqual([
      { ok: false, code: "RATE_LIMITED" },
    ]);
    expect(await send(context, payload)).toEqual([{ ok: true }]);
    expect(posted).toHaveLength(1);
  });

  it("posts every message from a client that sends no id", async () => {
    const { context, posted } = makeContext();

    await send(context, { content: "Hello" });
    await send(context, { content: "Hello" });

    expect(posted).toHaveLength(2);
  });
});
