import { describe, expect, it } from "vitest";
import { connect, joinAs, receive, socket, view } from "./test/appHarness";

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
