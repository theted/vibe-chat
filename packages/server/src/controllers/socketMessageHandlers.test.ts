import { describe, expect, it } from "bun:test";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import type { RateLimiter } from "@/services/RateLimiter.js";
import type { ChatMessage } from "@/types.js";
import type { SocketHandlerContext } from "./socketHandlerContext.js";
import { handleUserMessage } from "./socketMessageHandlers.js";
import {
  eventsOf,
  makeFakeContext,
  makeFakeSocket,
  stub,
} from "./socketTestUtils.js";

type ReplyLookup = { roomId: string; messageId: string };

/**
 * Ada in the main room, with an orchestrator that records what it is asked
 * to quote and what gets posted.
 */
const makeContext = ({ onPost = () => {} }: { onPost?: () => void } = {}) => {
  const posted: ChatMessage[] = [];
  const lookups: ReplyLookup[] = [];
  const { context } = makeFakeContext({
    members: {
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
      addMessage: (message: ChatMessage) => {
        onPost();
        posted.push(message);
      },
    },
  });
  context.connectedUsers.set("socket-1", {
    username: "Ada",
    roomId: "default",
    joinedAt: 0,
  });
  return { context, posted, lookups };
};

const withoutQuota = (context: SocketHandlerContext): SocketHandlerContext => ({
  ...context,
  rateLimiter: stub<RateLimiter>({
    check: async () => ({ allowed: false, remaining: 0 }),
  }),
});

/** Send a payload as Ada's client would: the acks it hears back. */
const send = async (
  context: SocketHandlerContext,
  payload: unknown,
  socket = makeFakeSocket(),
) => {
  const acks: unknown[] = [];
  await handleUserMessage(context, socket, payload, (result) =>
    acks.push(result),
  );
  return acks;
};

describe("handleUserMessage quote-replies", () => {
  it("attaches the server's snapshot of the quoted message", async () => {
    const { context, posted, lookups } = makeContext();

    await handleUserMessage(context, makeFakeSocket(), {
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

    await handleUserMessage(context, makeFakeSocket(), {
      content: "Hello",
      replyToMessageId: "elsewhere",
    });

    expect(posted[0].content).toBe("Hello");
    expect(posted[0].replyToMessageId).toBeUndefined();
  });
});

describe("handleUserMessage with a malformed payload", () => {
  it.each([
    ["no payload", undefined],
    ["content that is not a string", { content: { length: 3 } }],
    ["blank content", { content: "   " }],
  ])("refuses %s without posting", async (_label, payload) => {
    const { context, posted } = makeContext();
    const socket = makeFakeSocket();

    await handleUserMessage(context, socket, payload);

    expect(posted).toEqual([]);
    expect(eventsOf(socket.sent, SOCKET_EVENTS.ERROR)).toEqual([
      { message: "Message content is required" },
    ]);
  });

  it("measures length after trimming, like every other field", async () => {
    const { context, posted } = makeContext();

    await handleUserMessage(context, makeFakeSocket(), {
      content: `${" ".repeat(600)}hello${" ".repeat(600)}`,
    });

    expect(posted.map((message) => message.content)).toEqual(["hello"]);
  });
});

describe("handleUserMessage acknowledgement", () => {
  it("acknowledges a posted message once", async () => {
    const { context, posted } = makeContext();

    expect(await send(context, { content: "Hello" })).toEqual([{ ok: true }]);
    expect(posted).toHaveLength(1);
  });

  it("refuses a socket that has not rejoined after a reconnect", async () => {
    const { context, posted } = makeContext();
    const fresh = makeFakeSocket("socket-2");

    expect(await send(context, { content: "Hello" }, fresh)).toEqual([
      { ok: false },
    ]);
    expect(posted).toEqual([]);
  });

  it("says why it refused a message", async () => {
    const { context } = makeContext();
    const limited = withoutQuota(context);

    expect(await send(context, { content: "  " })).toEqual([
      { ok: false, code: "INVALID_MESSAGE" },
    ]);
    expect(await send(limited, { content: "Hello" })).toEqual([
      { ok: false, code: "RATE_LIMITED" },
    ]);
  });

  it("refuses when posting throws", async () => {
    const { context } = makeContext({
      onPost: () => {
        throw new Error("queue full");
      },
    });

    expect(await send(context, { content: "Hello" })).toEqual([{ ok: false }]);
  });
});

describe("handleUserMessage resends", () => {
  it("posts a message sent twice under one id once, and acks both", async () => {
    const { context, posted } = makeContext();
    const payload = { content: "Hello", clientMessageId: "m1" };

    expect(await send(context, payload)).toEqual([{ ok: true }]);
    expect(await send(context, payload)).toEqual([{ ok: true }]);
    expect(posted).toHaveLength(1);
  });

  it("posts a resend whose first try was refused", async () => {
    const { context, posted } = makeContext();
    const limited = withoutQuota(context);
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
