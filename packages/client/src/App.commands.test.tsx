import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { MESSAGE_ACK_TIMEOUT_MS } from "./constants/chat";
import {
  joinAs,
  message,
  receive,
  renderApp,
  send,
  socket,
  toasts,
  transcript,
} from "./test/appHarness";

describe("slash commands", () => {
  it("has the server clear the room, and empties it when told", async () => {
    await joinAs("ada");
    await receive("recent-messages", { messages: [message("Earlier")] });

    expect(await send("/clear")).toBe(true);

    expect(socket.emit).toHaveBeenCalledWith("clear-room");
    expect(socket.emitWithAck).not.toHaveBeenCalled();
    // Nothing goes until the server says the room was cleared
    expect(transcript()).toEqual(["Earlier"]);

    await receive("room-cleared", {
      roomId: "default",
      by: "Ada",
      timestamp: Date.now(),
    });

    expect(transcript()).toEqual(["Ada cleared the chat"]);
  });

  it("empties the room a guest is reading when it is cleared", async () => {
    renderApp();
    await receive("recent-messages", { messages: [message("Earlier")] });

    await receive("room-cleared", {
      roomId: "default",
      by: "Ada",
      timestamp: Date.now(),
    });

    expect(transcript()).toEqual([]);
  });

  it("shows the server's answer to /debug in the prompt viewer", async () => {
    await joinAs("ada");

    await send("/debug");
    expect(socket.emit).toHaveBeenCalledWith("get-last-prompt");

    await receive("last-prompt", {
      roomId: "default",
      prompt: {
        roomId: "default",
        aiId: "claude",
        aiName: "Claude",
        modelId: "claude-test",
        reply: "Hi there.",
        messages: [
          { role: "system", content: "Be brief." },
          { role: "user", content: "[#1 Ada (human)] hello" },
        ],
        createdAt: Date.now(),
      },
    });

    const viewer = await screen.findByRole("dialog", {
      name: "Prompt behind Claude's reply",
    });
    expect(viewer).toHaveTextContent("Be brief.");
    expect(viewer).toHaveTextContent("[#1 Ada (human)] hello");
    expect(viewer).toHaveTextContent("Hi there.");
  });

  it("says so when /debug finds no prompt on record", async () => {
    await joinAs("ada");

    await receive("last-prompt", { roomId: "default", prompt: null });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toasts()).toEqual([expect.stringContaining("No AI reply here")]);
  });

  it("refuses an unknown command, and keeps it in the composer", async () => {
    await joinAs("ada");
    socket.emit.mockClear();

    expect(await send("/shrug")).toBe(false);

    expect(socket.emit).not.toHaveBeenCalled();
    expect(socket.emitWithAck).not.toHaveBeenCalled();
    expect(toasts()).toEqual([expect.stringContaining("Unknown command")]);
  });

  it("runs /clear only on its own", async () => {
    await joinAs("ada");
    socket.emit.mockClear();

    expect(await send("/clear the typo")).toBe(false);

    expect(socket.emit).not.toHaveBeenCalled();
    expect(socket.emitWithAck).not.toHaveBeenCalled();
  });

  it("sends anything else as a message", async () => {
    await joinAs("ada");

    expect(await send("hello", "quoted-id")).toBe(true);

    expect(socket.emitWithAck).toHaveBeenCalledWith(
      "user-message",
      {
        content: "hello",
        replyToMessageId: "quoted-id",
        clientMessageId: expect.any(String),
      },
      MESSAGE_ACK_TIMEOUT_MS,
    );
  });
});
