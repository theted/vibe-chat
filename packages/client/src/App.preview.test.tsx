import { describe, expect, it } from "vitest";
import {
  PRIVATE_ROOM,
  connect,
  joinAs,
  logIn,
  message,
  receive,
  renderApp,
  transcript,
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
