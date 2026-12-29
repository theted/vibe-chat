import { describe, expect, it } from "vitest";
import { MAX_LOADED_MESSAGES } from "./constants/chat";
import {
  AI,
  PRIVATE_ROOM,
  PRIVATE_ROOM_JOINED,
  connect,
  joinAs,
  logIn,
  message,
  receive,
  renderApp,
  transcript,
  user,
  view,
} from "./test/appHarness";

const person = (username: string) => ({ username, joinedAt: 1 });
const names = () => view().participants.map(({ username }) => username);

describe("the room's transcript", () => {
  it("fills from the room's history, then follows new messages", async () => {
    await joinAs("ada");
    await receive("recent-messages", {
      roomId: "default",
      messages: [message("history")],
    });
    await receive("new-message", message("live"));
    await receive("new-message", message("no room id", { roomId: undefined }));

    expect(transcript()).toEqual(["history", "live", "no room id"]);
  });

  // Someone in the room gets each message as new-message; a preview copy
  // still on its way from before the join must not show it twice
  it("doesn't take a preview message into the room's transcript", async () => {
    await joinAs("ada");

    await receive("preview-message", {
      roomId: "default",
      message: message("for guests"),
    });

    expect(transcript()).toEqual([]);
  });

  it("holds only the newest messages", async () => {
    await joinAs("ada");

    for (let count = 0; count <= MAX_LOADED_MESSAGES; count += 1) {
      await receive("new-message", message(`message ${count}`));
    }

    expect(transcript()).toHaveLength(MAX_LOADED_MESSAGES);
    expect(transcript()[0]).toBe("message 1");
  });

  it("starts a private chat empty, not with the main room's messages", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", { messages: [message("main room talk")] });
    await logIn("ada");

    await receive("room-joined", PRIVATE_ROOM_JOINED);

    expect(transcript()).toEqual([]);
  });

  it("ignores history and messages for a room it has left", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);
    await receive("recent-messages", {
      roomId: PRIVATE_ROOM,
      messages: [message("ours", { roomId: PRIVATE_ROOM })],
    });

    await receive("recent-messages", {
      roomId: "default",
      messages: [message("late main 1"), message("late main 2")],
    });
    await receive("new-message", message("late main 3"));

    expect(transcript()).toEqual(["ours"]);
  });

  it("ignores the room it is leaving as soon as it asks for another", async () => {
    await joinAs("ada", { aiParticipants: [AI] });

    await user(() => view().onModelSelect?.(AI));
    await receive("new-message", message("late main"));
    await receive("recent-messages", {
      roomId: "default",
      messages: [message("late main history")],
    });

    expect(transcript()).toEqual([]);
  });
});

describe("the people in the room", () => {
  it("lists who the join reported, then follows arrivals and departures", async () => {
    await joinAs("ada", { participants: [person("ada")] });

    await receive("user-joined", { username: "bob" });
    await receive("user-joined", { username: "bob" });
    expect(names()).toEqual(["ada", "bob"]);

    await receive("user-typing-start", { username: "bob" });
    await receive("user-left", { username: "bob" });
    expect(names()).toEqual(["ada"]);
    expect(view().typingUsers).toEqual([]);
  });

  it("shows a guest the preview's people, not the room they left", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", { participants: [person("bob")] });
    await logIn("ada");
    await receive("room-joined", {
      roomId: "default",
      participants: [person("ada"), person("bob")],
    });
    expect(names()).toEqual(["ada", "bob"]);

    await user(() => view().onLogout());

    expect(names()).toEqual(["bob"]);
  });
});

describe("the model roster", () => {
  it("is unknown until the server reports it", async () => {
    renderApp();
    await connect();
    expect(view().aiParticipants).toBeNull();

    await receive("recent-messages", { aiParticipants: [AI] });
    expect(view().aiParticipants).toEqual([AI]);
  });

  it("takes an empty list for an answer", async () => {
    renderApp();
    await connect();

    await receive("recent-messages", { aiParticipants: [] });

    expect(view().aiParticipants).toEqual([]);
  });

  it("comes with the join", async () => {
    await joinAs("ada", { aiParticipants: [AI] });

    expect(view().aiParticipants).toEqual([AI]);
  });

  it("keeps the preview's roster when the join brings none", async () => {
    renderApp();
    await connect();
    await receive("preview-message", {
      roomId: "default",
      message: message("live"),
      aiParticipants: [AI],
    });
    await logIn("ada");

    await receive("room-joined", { roomId: "default" });

    expect(view().aiParticipants).toEqual([AI]);
  });

  it("drops a model when the server does", async () => {
    const other = { ...AI, id: "OTHER", alias: "other" };
    await joinAs("ada", { aiParticipants: [AI, other] });

    await receive("ai-participants", [AI]);
    expect(view().aiParticipants).toEqual([AI]);

    await receive("ai-participants", "not a list");
    expect(view().aiParticipants).toEqual([AI]);

    // The same list reaches the guest view
    await user(() => view().onLogout());
    expect(view().aiParticipants).toEqual([AI]);
  });
});

describe("the AI reply budget", () => {
  const status = (roomId: string, remaining: number) => ({
    roomId,
    status: "active",
    remaining,
    maxMessages: 10,
    messageCount: 10 - remaining,
  });

  it("is kept per room, and shown for the room on screen", async () => {
    await joinAs("ada", { aiStatus: status("default", 9) });
    expect(view().aiStatus).toEqual(status("default", 9));

    await receive("ai-status-changed", status("default", 3));
    await receive("ai-status-changed", status(PRIVATE_ROOM, 7));
    await receive("ai-status-changed", { roomId: "default" });
    await receive("ai-status-changed", undefined);
    expect(view().aiStatus).toEqual(status("default", 3));

    await receive("room-joined", PRIVATE_ROOM_JOINED);
    expect(view().aiStatus).toEqual(status(PRIVATE_ROOM, 7));

    await receive("recent-messages", {
      roomId: PRIVATE_ROOM,
      aiStatus: status(PRIVATE_ROOM, 6),
    });
    expect(view().aiStatus).toEqual(status(PRIVATE_ROOM, 6));
  });

  it("is the main room's for a guest", async () => {
    renderApp();
    await connect();
    expect(view().aiStatus).toBeUndefined();

    await receive("recent-messages", { aiStatus: status("default", 2) });

    expect(view().aiStatus).toEqual(status("default", 2));
  });
});
