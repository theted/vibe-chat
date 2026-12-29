import { describe, expect, it } from "vitest";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import {
  AI,
  PRIVATE_ROOM,
  ada,
  adaInPrivate,
  after,
  connection,
  guest,
  history,
  live,
  preview,
  roomJoined,
  server,
  shown,
} from "@/test/sessionFixtures";
import { createInitialSession, selectAIStatus } from "./sessionState";

describe("starting up", () => {
  it("covers the app until it knows whether a name was saved", () => {
    const fresh = createInitialSession(false);
    expect(fresh).toMatchObject({
      connection: { connected: false },
      isAuthLoading: true,
      aiParticipants: null,
    });

    expect(guest.isAuthLoading).toBe(false);
    expect(
      after(fresh, { type: "savedUsernameLoaded", username: "ada" }),
    ).toMatchObject({
      username: "ada",
      hasSavedUsername: true,
      isAuthLoading: true,
    });
  });

  it("gives up the cover when the join takes too long", () => {
    const waiting = after(guest, { type: "joinRequested", roomId: "default" });
    expect(waiting.isAuthLoading).toBe(true);

    expect(after(waiting, { type: "authLoadingTimedOut" }).isAuthLoading).toBe(
      false,
    );
  });
});

describe("joining a room", () => {
  it("covers the app for a first join only", () => {
    expect(
      after(guest, { type: "joinRequested", roomId: PRIVATE_ROOM }),
    ).toMatchObject({
      isAuthLoading: true,
      isJoinPending: true,
      currentRoomId: PRIVATE_ROOM,
    });
    expect(
      after(ada, { type: "joinRequested", roomId: PRIVATE_ROOM }),
    ).toMatchObject({ isAuthLoading: false, isJoinPending: true });
  });

  it("settles into the room the server let it into", () => {
    const state = after(
      guest,
      { type: "errorShown", message: "old news" },
      { type: "joinRequested", roomId: PRIVATE_ROOM },
      roomJoined(PRIVATE_ROOM, {
        privateAiIds: ["MODEL"],
        participants: [{ username: "ada" }],
        aiParticipants: [AI],
        aiStatus: { roomId: PRIVATE_ROOM, status: "active" },
      }),
    );

    expect(state).toMatchObject({
      isJoined: true,
      isJoinPending: false,
      isAuthLoading: false,
      hasSavedUsername: true,
      currentRoomId: PRIVATE_ROOM,
      roomInfo: { roomId: PRIVATE_ROOM, topic: "t", privateAiIds: ["MODEL"] },
      room: { messages: [], participants: [{ username: "ada" }] },
      aiParticipants: [AI],
      error: null,
    });
    expect(selectAIStatus(state)?.roomId).toBe(PRIVATE_ROOM);
  });

  it("brings the preview along into the main room, not into a private one", () => {
    const reading = after(guest, history("default", "main talk"));

    expect(shown(after(reading, roomJoined("default")))).toEqual(["main talk"]);
    expect(shown(after(reading, roomJoined(PRIVATE_ROOM)))).toEqual([]);
  });

  it("falls back on the preview for a join without people or models", () => {
    const reading = after(
      guest,
      server(SOCKET_EVENTS.RECENT_MESSAGES, {
        participants: [{ username: "bob" }],
        aiParticipants: [AI],
      }),
    );

    expect(after(reading, roomJoined())).toMatchObject({
      room: { participants: [{ username: "bob" }] },
      aiParticipants: [AI],
    });
  });

  it("empties the view when moving to another room", () => {
    const busy = after(
      ada,
      history("default", "main talk"),
      server(SOCKET_EVENTS.USER_TYPING_START, { username: "bob" }),
      server(SOCKET_EVENTS.AI_GENERATING_START, { aiId: "MODEL" }),
    );

    const moving = after(busy, {
      type: "joinRequested",
      roomId: PRIVATE_ROOM,
      isRoomSwitch: true,
    });

    expect(moving).toMatchObject({ typingUsers: [], typingAIs: [] });
    expect(shown(moving)).toEqual([]);
    // Or the main room's old transcript would greet them on the way back
    expect(moving.preview.messages).toEqual([]);
  });
});

describe("a refused join", () => {
  it("leaves a first-timer a guest whose name is not tried again", () => {
    const refused = after(
      createInitialSession(true),
      { type: "savedUsernameLoaded", username: "bad name" },
      { type: "joinRequested", roomId: "default" },
      { type: "joinRefused" },
    );

    expect(refused).toMatchObject({
      isJoined: false,
      isJoinPending: false,
      isAuthLoading: false,
      hasSavedUsername: false,
      username: "bad name",
    });
  });

  it("leaves someone switching rooms joined", () => {
    const refused = after(
      ada,
      { type: "joinRequested", roomId: PRIVATE_ROOM, isRoomSwitch: true },
      { type: "joinRefused" },
    );

    expect(refused).toMatchObject({
      isJoined: true,
      isJoinPending: false,
      hasSavedUsername: true,
    });
    // Still in the main room, so its messages are theirs to see
    expect(shown(after(refused, live("main talk", "default")))).toEqual([
      "main talk",
    ]);
  });

  it("drops someone rejoining to the guest view, as it is by then", () => {
    const refused = after(
      adaInPrivate,
      connection(false),
      connection(true),
      { type: "joinRequested", roomId: PRIVATE_ROOM },
      // What a reconnected socket gets as a guest, while the rejoin waits
      history("default", "main talk"),
      preview("more main talk"),
      { type: "joinRefused" },
    );

    expect(refused).toMatchObject({
      isJoined: false,
      isRejoining: false,
      hasSavedUsername: false,
      roomInfo: { topic: "General discussion" },
    });
    expect(refused.roomInfo.roomId).toBeUndefined();
    expect(shown(refused)).toEqual(["main talk", "more main talk"]);
  });

  it("only stops waiting when it will be asked again", () => {
    const rejoining = after(ada, connection(false), connection(true), {
      type: "joinRequested",
      roomId: "default",
    });

    expect(after(rejoining, { type: "joinPostponed" })).toEqual({
      ...rejoining,
      isJoinPending: false,
    });
  });
});
