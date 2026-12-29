import { describe, expect, it, vi } from "vitest";
import { UNCONFIRMED_MESSAGE_GRACE_MS } from "./constants/chat";
import { MESSAGE_NOT_SENT } from "./services/messageDelivery";
import { SocketOfflineError } from "./services/SocketService";
import {
  advance,
  connect,
  joinAs,
  message,
  receive,
  send,
  sentMessageIds,
  socket,
  toasts,
  user,
  view,
} from "./test/appHarness";

const fromAda = (id: string, content = "hello") =>
  message(content, { id, sender: "ada" });
const handedBack = () => view().rejectedDraft?.content ?? null;
const loseNextAck = (reason = "socket has been disconnected") =>
  socket.emitWithAck.mockRejectedValueOnce(new Error(reason));

/** The connection drops and comes back; the server takes the rejoin. */
const dropAndRejoin = async (history: unknown[]) => {
  await connect(false);
  await connect(true);
  await receive("room-joined", { roomId: "default", topic: "t" });
  await receive("recent-messages", { roomId: "default", messages: history });
};

describe("message delivery", () => {
  it("keeps a message the server acknowledged", async () => {
    await joinAs("ada");

    await send();

    expect(handedBack()).toBeNull();
  });

  it("hands back a message the server refused", async () => {
    await joinAs("ada");
    socket.emitWithAck.mockResolvedValueOnce({ ok: false });

    await send();

    expect(handedBack()).toBe("hello");
    // The refusal's reason arrives as an error event, with its own toast
    expect(toasts()).toEqual([]);
  });

  it("hands back a message the rate limit refused", async () => {
    await joinAs("ada");

    await send();
    await receive("error", { message: "Slow down" });
    expect(handedBack()).toBeNull();

    socket.emitWithAck.mockResolvedValueOnce({
      ok: false,
      code: "RATE_LIMITED",
    });
    await send();
    await receive("error", {
      message: "You can send 10 messages per hour.",
      code: "RATE_LIMITED",
    });
    expect(handedBack()).toBe("hello");
  });

  it("hands back a message it couldn't send while offline", async () => {
    await joinAs("ada");
    socket.emitWithAck.mockRejectedValueOnce(
      new SocketOfflineError("user-message"),
    );

    await send();

    expect(handedBack()).toBe("hello");
    expect(toasts()).toEqual([MESSAGE_NOT_SENT]);
  });

  it("keeps a message that reached the room before its ack was lost", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();

    await dropAndRejoin([fromAda("posted")]);

    expect(handedBack()).toBeNull();
  });

  it("hands back a message the room never got", async () => {
    await joinAs("ada");
    // An earlier message with the same text is not this one
    await receive("new-message", fromAda("earlier"));
    loseNextAck();
    await send();

    await dropAndRejoin([fromAda("earlier")]);

    expect(handedBack()).toBe("hello");
    expect(toasts()).toEqual([MESSAGE_NOT_SENT]);
  });

  it("settles each of two lost sends of the same text on its own", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();
    loseNextAck();
    await send();

    await dropAndRejoin([fromAda("only one posted")]);

    expect(handedBack()).toBe("hello");
  });

  it("hands several lost messages back together", async () => {
    await joinAs("ada");
    loseNextAck();
    await send("first");
    loseNextAck();
    await send("second");

    await dropAndRejoin([]);

    expect(handedBack()).toBe("first\nsecond");
  });

  it("leaves a lost message alone until the rejoin's history arrives", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();

    await connect(false);
    await connect(true);
    // The guest preview a reconnect gets before the rejoin lands
    await receive("recent-messages", { roomId: "default", messages: [] });
    expect(handedBack()).toBeNull();

    await receive("room-joined", { roomId: "default", topic: "t" });
    // Another room's history says nothing about this one
    await receive("recent-messages", { roomId: "elsewhere", messages: [] });
    expect(handedBack()).toBeNull();

    await receive("recent-messages", { roomId: "default", messages: [] });
    expect(handedBack()).toBe("hello");
  });

  it("hands lost messages back when the rejoin is refused", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();

    await connect(false);
    await connect(true);
    await receive("error", { message: "Failed to join room" });

    expect(handedBack()).toBe("hello");
  });

  it("sends a handed-back message again under its first id", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();
    await dropAndRejoin([]);

    await send();

    const [first, resend] = sentMessageIds();
    expect(resend).toBe(first);
  });

  it("gives a slow server time to post before handing a message back", async () => {
    await joinAs("ada");
    vi.useFakeTimers();
    loseNextAck("operation has timed out");

    await send();
    expect(handedBack()).toBeNull();

    await advance(UNCONFIRMED_MESSAGE_GRACE_MS);
    expect(handedBack()).toBe("hello");
  });

  it("keeps a slow server's message once it shows up", async () => {
    await joinAs("ada");
    vi.useFakeTimers();
    loseNextAck("operation has timed out");

    await send();
    await receive("new-message", fromAda("late"));

    await advance(UNCONFIRMED_MESSAGE_GRACE_MS);
    expect(handedBack()).toBeNull();
  });

  it("waits for the room's history while a slow send is rejoining", async () => {
    await joinAs("ada");
    vi.useFakeTimers();
    loseNextAck("operation has timed out");
    await send();
    await connect(false);

    await advance(UNCONFIRMED_MESSAGE_GRACE_MS * 2);
    expect(handedBack()).toBeNull();

    await connect(true);
    await receive("room-joined", { roomId: "default", topic: "t" });
    await receive("recent-messages", {
      roomId: "default",
      messages: [fromAda("posted")],
    });
    await advance(UNCONFIRMED_MESSAGE_GRACE_MS);
    expect(handedBack()).toBeNull();
  });

  // A server older than the ack never answers, but the message still posts
  it("trusts the message coming back when no ack does", async () => {
    await joinAs("ada");
    let timeOut = (_error: Error) => {};
    socket.emitWithAck.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        timeOut = reject;
      }),
    );

    await send();
    await receive("new-message", fromAda("m1"));
    await user(() => timeOut(new Error("operation has timed out")));

    expect(handedBack()).toBeNull();
  });

  it("doesn't take someone else's message for its own", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();

    await dropAndRejoin([message("hello", { id: "theirs", sender: "bob" })]);

    expect(handedBack()).toBe("hello");
  });
});
