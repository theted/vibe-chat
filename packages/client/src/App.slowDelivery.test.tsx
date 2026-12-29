import { describe, expect, it, vi } from "vitest";
import { UNCONFIRMED_MESSAGE_GRACE_MS } from "./constants/chat";
import {
  AI,
  advance,
  connect,
  joinAs,
  message,
  receive,
  send,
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

// No ack on a live connection says nothing: the server may be slow, or
// older than acks. The room settles whether the message was posted.
describe("a send the server doesn't answer in time", () => {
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

  // Handed back as "not sent", it could not be sent again either: the
  // server drops a second message under the id of one it has posted
  it("keeps a message that shows up after its room was left", async () => {
    await joinAs("ada", { aiParticipants: [AI] });
    vi.useFakeTimers();
    loseNextAck("operation has timed out");
    await send();

    await user(() => view().onModelSelect?.(AI));
    await receive(
      "new-message",
      message("hello", { id: "late", sender: "ada", roomId: "default" }),
    );

    await advance(UNCONFIRMED_MESSAGE_GRACE_MS);
    expect(handedBack()).toBeNull();
    expect(toasts()).toEqual([]);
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
});
