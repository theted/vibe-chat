import { describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import {
  AI,
  PRIVATE_ROOM,
  PRIVATE_ROOM_JOINED,
  connect,
  joinAs,
  joinEmits,
  message,
  receive,
  renderApp,
  toasts,
  transcript,
  user,
  view,
} from "./test/appHarness";

const isOverlayShown = () => Boolean(screen.queryByTestId("loading-overlay"));
const typeDraft = (text: string) =>
  fireEvent.change(screen.getByTestId("draft"), { target: { value: text } });
const lastJoin = () => joinEmits().slice(-1)[0]?.[1];

describe("switching rooms", () => {
  it("opens a private chat with the picked model, chat still on screen", async () => {
    await joinAs("ada", { aiParticipants: [AI] });
    await receive("new-message", message("main room talk"));
    typeDraft("half a thought");

    await user(() => view().onModelSelect?.(AI));

    expect(lastJoin()).toEqual({ username: "ada", roomId: PRIVATE_ROOM });
    expect(isOverlayShown()).toBe(false);
    // The room just left must not show under the new one's name
    expect(transcript()).toEqual([]);

    await receive("room-joined", PRIVATE_ROOM_JOINED);

    expect(view()).toMatchObject({
      isPrivateChat: true,
      privateChatAis: [AI],
      privateRoster: { memberIds: [AI.id], isFull: false },
    });
    expect(transcript()).toEqual([]);
    expect(screen.getByTestId("draft")).toHaveValue("half a thought");
  });

  // The server drops a join sent too fast, and says so. The user is still
  // in the room they were leaving, whose messages used to be ignored from
  // then on, their own included
  it("stays with the room it was in when the switch is refused", async () => {
    await joinAs("ada", { aiParticipants: [AI] });

    await user(() => view().onModelSelect?.(AI));
    await receive("error", { message: "You're sending too fast." });
    await receive("new-message", message("main room talk"));

    expect(view()).toMatchObject({
      isAuthenticated: true,
      isPrivateChat: false,
    });
    expect(transcript()).toEqual(["main room talk"]);
  });

  it("shows the room's transcript again when the switch is refused", async () => {
    await joinAs("ada", { aiParticipants: [AI] });
    await receive("new-message", message("before the switch"));

    await user(() => view().onModelSelect?.(AI));
    // Still in the main room as far as the server knows, so it keeps talking
    await receive("new-message", message("during the switch"));
    expect(transcript()).toEqual([]);
    await receive("error", { message: "You're sending too fast." });

    expect(transcript()).toEqual(["before the switch", "during the switch"]);
  });

  it("moves to the new cast's room, taking the transcript along", async () => {
    const other = { ...AI, id: "OTHER", alias: "other", name: "Other" };
    await joinAs("ada", {
      ...PRIVATE_ROOM_JOINED,
      aiParticipants: [AI, other],
    });

    await user(() => view().onModelSelect?.(other));

    expect(lastJoin()).toEqual({
      username: "ada",
      roomId: `private:ada:${AI.id}+OTHER`,
      carryHistoryFrom: PRIVATE_ROOM,
    });
  });

  it("keeps the last model in a private chat", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);
    const joinsSoFar = joinEmits().length;

    await user(() => view().onModelSelect?.(AI));

    expect(joinEmits()).toHaveLength(joinsSoFar);
  });

  it("goes back to the main room", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);
    await receive(
      "new-message",
      message("private words", { roomId: PRIVATE_ROOM }),
    );

    await user(() => view().onPrivateConversationEnd?.());

    expect(lastJoin()).toEqual({ username: "ada", roomId: "default" });
    expect(transcript()).toEqual([]);
  });

  it("doesn't let a guest open a private chat", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", { aiParticipants: [AI] });

    await user(() => view().onModelSelect?.(AI));

    expect(joinEmits()).toEqual([]);
  });

  // The switch went out before the rejoin, which then put the user back in
  // the main room with an empty transcript
  it("waits with a switch until the connection is back", async () => {
    await joinAs("ada");
    await receive("new-message", message("still here"));
    await connect(false);
    const joinsBefore = joinEmits().length;

    await user(() => view().onModelSelect?.(AI));

    expect(joinEmits()).toHaveLength(joinsBefore);
    expect(transcript()).toEqual(["still here"]);
    expect(toasts()).toEqual(["Reconnecting. Pick a room again in a moment."]);
  });

  it("opens no private chat for a guest with a name half typed", async () => {
    renderApp();
    await connect();
    await user(() => view().onUsernameChange("ad"));

    await user(() => view().onModelSelect?.(AI));

    expect(joinEmits()).toEqual([]);
  });
});
