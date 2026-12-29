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
  socket,
  transcript,
  user,
  view,
} from "./test/appHarness";

const person = (username: string) => ({ username, joinedAt: 1 });
const names = () => view().participants.map(({ username }) => username);

describe("the guest preview", () => {
  it("shows a guest the main room as it happens", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", {
      roomId: "default",
      messages: [message("history")],
      participants: [person("bob")],
    });
    await receive("preview-message", {
      roomId: "default",
      message: message("live"),
      participants: [person("bob"), person("cy")],
    });

    expect(transcript()).toEqual(["history", "live"]);
    expect(names()).toEqual(["bob", "cy"]);
  });

  it("never shows a guest another room's messages", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", {
      roomId: "default",
      messages: [message("main")],
    });

    await receive("preview-message", {
      roomId: PRIVATE_ROOM,
      message: message("secret", { roomId: PRIVATE_ROOM }),
      participants: [person("ada")],
    });
    await receive("recent-messages", {
      roomId: PRIVATE_ROOM,
      messages: [message("secret history", { roomId: PRIVATE_ROOM })],
      participants: [person("ada")],
    });
    await receive("preview-message", {
      roomId: "default",
      message: message("public"),
    });

    expect(transcript()).toEqual(["main", "public"]);
    expect(names()).toEqual([]);
  });

  it("keeps what a guest was reading when they join the main room", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", {
      messages: [message("history")],
      participants: [person("bob")],
    });
    await logIn("ada");

    await receive("room-joined", { roomId: "default", topic: "t" });

    expect(transcript()).toEqual(["history"]);
    // The join said nobody is here, which can't be: the preview's list stays
    expect(names()).toEqual(["bob"]);
  });

  // The cache kept every room, private chats included, under one key and
  // every connect overwrote it anyway (dropped 2026-12-03)
  it("keeps no transcript in localStorage, and deletes an old one", async () => {
    localStorage.setItem(
      "ai-chat-messages",
      JSON.stringify([{ id: "old", content: "private words" }]),
    );

    await joinAs("ada");
    await receive("recent-messages", {
      messages: [message("From the server")],
    });

    expect(transcript()).toEqual(["From the server"]);
    expect(localStorage.getItem("ai-chat-messages")).toBeNull();
  });
});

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

describe("typing indicators", () => {
  const typist = (name: string, isLocal = false) => ({
    id: name.toLowerCase(),
    name,
    displayName: name,
    normalized: name.toLowerCase(),
    type: "user",
    isLocal,
  });

  it("shows who is typing in this room, until they stop", async () => {
    await joinAs("ada");

    await receive("user-typing-start", { username: "Bob", roomId: "default" });
    await receive("user-typing-start", { username: "bob", roomId: "default" });
    await receive("user-typing-start", { name: "Cy", displayName: "Cyrus" });
    await receive("user-typing-start", {});
    expect(view().typingUsers).toEqual([
      typist("Bob"),
      { ...typist("Cy"), displayName: "Cyrus" },
    ]);

    await receive("user-typing-stop", { username: "BOB" });
    await receive("user-typing-stop", {});
    expect(view().typingUsers).toEqual([
      { ...typist("Cy"), displayName: "Cyrus" },
    ]);
  });

  it("marks the reader's own typing", async () => {
    await joinAs("ada");

    await receive("user-typing-start", { username: "Ada" });

    expect(view().typingUsers).toEqual([typist("Ada", true)]);
  });

  it("ignores typing in another room, but never a stop", async () => {
    await joinAs("ada");
    await receive("user-typing-start", { username: "bob" });

    await receive("user-typing-start", { username: "cy", roomId: "elsewhere" });
    await receive("ai-generating-start", { aiId: "X", roomId: "elsewhere" });
    await receive("user-typing-stop", { username: "bob", roomId: "elsewhere" });

    expect(view()).toMatchObject({ typingUsers: [], typingAIs: [] });
  });

  it("shows which models are writing, until they are done", async () => {
    await joinAs("ada");

    await receive("ai-generating-start", {
      aiId: "OPENAI_GPT5_5",
      displayName: "GPT-5.5",
      alias: "gpt-5-5",
      emoji: "🌍",
    });
    // The same model again, by id and then by name only
    await receive("ai-generating-start", { aiId: "OPENAI_GPT5_5" });
    await receive("ai-generating-start", { aiName: "GPT-5-5" });
    await receive("ai-generating-start", {
      providerKey: "ANTHROPIC",
      modelKey: "CLAUDE",
    });
    expect(view().typingAIs).toEqual([
      {
        id: "OPENAI_GPT5_5",
        name: "gpt-5-5",
        displayName: "GPT-5.5",
        alias: "gpt-5-5",
        normalizedAlias: "gpt55",
        type: "ai",
        emoji: "🌍",
      },
      expect.objectContaining({
        id: "ANTHROPIC_CLAUDE",
        name: "ANTHROPIC_CLAUDE",
        displayName: "ANTHROPIC_CLAUDE",
      }),
    ]);

    await receive("ai-generating-stop", { alias: "GPT-5-5" });
    await receive("ai-generating-stop", {
      providerKey: "ANTHROPIC",
      modelKey: "CLAUDE",
    });
    expect(view().typingAIs).toEqual([]);
  });

  it("forgets everyone when the connection drops or the room changes", async () => {
    await joinAs("ada");
    const startTyping = async () => {
      await receive("user-typing-start", { username: "bob" });
      await receive("ai-generating-start", { aiId: "X" });
      expect(view().typingUsers).toHaveLength(1);
      expect(view().typingAIs).toHaveLength(1);
    };

    await startTyping();
    await connect(false);
    expect(view()).toMatchObject({ typingUsers: [], typingAIs: [] });

    await connect(true);
    await startTyping();
    await receive("room-joined", { roomId: "default", topic: "t" });
    expect(view()).toMatchObject({ typingUsers: [], typingAIs: [] });
  });

  it("tells the server when the reader types", async () => {
    await joinAs("ada");
    view().onTypingStart();
    view().onTypingStop();

    expect(socket.emit).toHaveBeenCalledWith("user-typing-start");
    expect(socket.emit).toHaveBeenCalledWith("user-typing-stop");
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
