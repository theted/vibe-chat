import { describe, expect, it } from "vitest";
import { MESSAGE_NOT_SENT } from "./services/messageDelivery";
import { SocketOfflineError } from "./services/SocketService";
import {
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

  it("doesn't take someone else's message for its own", async () => {
    await joinAs("ada");
    loseNextAck();
    await send();

    await dropAndRejoin([message("hello", { id: "theirs", sender: "bob" })]);

    expect(handedBack()).toBe("hello");
  });

  // The composer adds the hand-back each time it mounts, which a login by
  // hand makes it do
  describe("once a handed-back message is dealt with", () => {
    const sendRefused = async () => {
      socket.emitWithAck.mockResolvedValueOnce({ ok: false });
      await send();
      expect(handedBack()).toBe("hello");
    };

    it("forgets it when something is sent after it", async () => {
      await joinAs("ada");
      await sendRefused();

      await send();

      expect(handedBack()).toBeNull();
    });

    it("forgets it on logout, so the next user doesn't get it", async () => {
      await joinAs("ada");
      await sendRefused();

      await user(() => view().onLogout());

      expect(handedBack()).toBeNull();
    });

    it("doesn't hand back a message still on its way at logout", async () => {
      await joinAs("ada");
      let loseAck = (_error: Error) => {};
      socket.emitWithAck.mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          loseAck = reject;
        }),
      );
      await send();

      await user(() => view().onLogout());
      await user(() => loseAck(new Error("socket has been disconnected")));
      await receive("recent-messages", { roomId: "default", messages: [] });

      expect(handedBack()).toBeNull();
      expect(toasts()).toEqual([]);
    });
  });
});
