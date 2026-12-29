import { describe, expect, it } from "vitest";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { MAX_LOADED_MESSAGES } from "@/constants/chat";
import {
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
import { SERVER_EVENTS } from "./sessionReducer";
import { selectAIStatus, selectRoomView } from "./sessionState";

describe("a dropped connection", () => {
  it("keeps a joined user in their room, marked as rejoining", () => {
    const typing = after(
      adaInPrivate,
      server(SOCKET_EVENTS.USER_TYPING_START, { username: "bob" }),
      server(SOCKET_EVENTS.AI_GENERATING_START, { aiId: "MODEL" }),
    );

    const dropped = after(typing, connection(false));

    expect(dropped).toMatchObject({
      connection: { connected: false },
      isJoined: true,
      isRejoining: true,
      typingUsers: [],
      typingAIs: [],
    });
    expect(shown(dropped)).toEqual(["private words"]);
    expect(after(dropped, connection(true)).isRejoining).toBe(true);
  });

  // The join and the drop can arrive in one tick, before anything renders
  it("marks a user who joined a moment ago as rejoining too", () => {
    const dropped = after(
      guest,
      { type: "joinRequested", roomId: "default" },
      roomJoined(),
      connection(false),
    );

    expect(dropped.isRejoining).toBe(true);
  });

  it("leaves a guest a guest", () => {
    expect(after(guest, connection(false)).isRejoining).toBe(false);
  });

  it("keeps the transcript through the rejoin, until history replaces it", () => {
    const rejoined = after(
      adaInPrivate,
      connection(false),
      connection(true),
      // The main room's history, sent to every socket that connects
      history("default", "main talk"),
      roomJoined(PRIVATE_ROOM),
    );
    expect(rejoined.isRejoining).toBe(false);
    expect(shown(rejoined)).toEqual(["private words"]);

    expect(shown(after(rejoined, history(PRIVATE_ROOM, "fresh")))).toEqual([
      "fresh",
    ]);
  });
});

describe("messages", () => {
  it("shows a guest the main room, and nothing else", () => {
    const state = after(
      guest,
      history(undefined, "history"),
      preview("live"),
      history(PRIVATE_ROOM, "secret history"),
      preview("secret", PRIVATE_ROOM),
      server(SOCKET_EVENTS.PREVIEW_MESSAGE, { roomId: "default" }),
    );

    expect(shown(state)).toEqual(["history", "live"]);
  });

  it("shows a joined user their room, and nothing else", () => {
    const state = after(
      adaInPrivate,
      live("ours", PRIVATE_ROOM),
      live("no room id"),
      live("theirs", "default"),
      history("default", "main talk"),
      history(undefined, "main talk"),
      preview("for guests"),
    );

    expect(shown(state)).toEqual(["private words", "ours", "no room id"]);
  });

  it("follows the room being joined before the server confirms it", () => {
    const moving = after(ada, {
      type: "joinRequested",
      roomId: PRIVATE_ROOM,
      isRoomSwitch: true,
    });

    expect(shown(after(moving, live("late", "default")))).toEqual([]);
    expect(shown(after(moving, history(PRIVATE_ROOM, "early")))).toEqual([
      "early",
    ]);
  });

  it("keeps only the newest of each transcript", () => {
    const many = Array.from(
      { length: MAX_LOADED_MESSAGES + 2 },
      (_, index) => `message ${index}`,
    );

    const inRoom = after(ada, ...many.map((content) => live(content)));
    const previewed = after(guest, ...many.map((content) => preview(content)));

    for (const state of [inRoom, previewed]) {
      expect(shown(state)).toHaveLength(MAX_LOADED_MESSAGES);
      expect(shown(state)[0]).toBe("message 2");
    }
  });

  it("leaves a notice in a cleared room, and an empty preview", () => {
    const cleared = server(SOCKET_EVENTS.ROOM_CLEARED, {
      roomId: "default",
      by: "Bob",
      timestamp: 7,
    });

    expect(selectRoomView(after(ada, live("talk"), cleared)).messages).toEqual([
      {
        id: "room-cleared-7",
        sender: "System",
        senderType: "system",
        content: "Bob cleared the chat",
        timestamp: 7,
      },
    ]);
    expect(shown(after(guest, history("default", "talk"), cleared))).toEqual(
      [],
    );
  });

  it("keeps the preview when a private room is cleared", () => {
    const state = after(
      guest,
      history("default", "main talk"),
      roomJoined(PRIVATE_ROOM),
      server(SOCKET_EVENTS.ROOM_CLEARED, {
        roomId: PRIVATE_ROOM,
        by: "ada",
        timestamp: 7,
      }),
    );

    expect(state.preview.messages).toHaveLength(1);
  });
});

describe("logging out", () => {
  it("returns to the guest view with nothing of the session left", () => {
    const state = after(
      guest,
      history("default", "main talk"),
      { type: "usernameChanged", username: "ada" },
      { type: "joinRequested", roomId: "default" },
      roomJoined("default", { privateAiIds: ["MODEL"] }),
      live("room talk"),
      server(SOCKET_EVENTS.USER_TYPING_START, { username: "bob" }),
      { type: "errorShown", message: "Slow down" },
      connection(false),
      { type: "loggedOut" },
    );

    expect(state).toMatchObject({
      username: "",
      hasSavedUsername: false,
      isJoined: false,
      isRejoining: false,
      isAuthLoading: false,
      roomInfo: { topic: "General discussion" },
      typingUsers: [],
      error: null,
    });
    expect(state.roomInfo.privateAiIds).toBeUndefined();
    expect(shown(state)).toEqual(["main talk"]);
  });

  it("turns back to the main room from a private chat", () => {
    const state = after(adaInPrivate, { type: "loggedOut" });

    expect(state.currentRoomId).toBe("default");
    expect(state.roomInfo.roomId).toBeUndefined();
  });

  it("isn't mistaken for a drop when the socket restarts", () => {
    const state = after(ada, { type: "loggedOut" }, connection(false));

    expect(state.isRejoining).toBe(false);
  });
});

describe("server events", () => {
  it("each survive a missing payload", () => {
    for (const event of SERVER_EVENTS) {
      expect(() => after(ada, server(event))).not.toThrow();
    }
  });

  it("show an error until it expires", () => {
    const failed = after(ada, { type: "errorShown", message: "Slow down" });
    expect(failed.error).toBe("Slow down");

    expect(after(failed, { type: "errorExpired" }).error).toBeNull();
  });

  it("report the AI budget of the room on screen", () => {
    const status = (roomId: string, remaining: number) =>
      server(SOCKET_EVENTS.AI_STATUS_CHANGED, {
        roomId,
        status: "active",
        remaining,
      });
    const state = after(
      adaInPrivate,
      status("default", 1),
      status(PRIVATE_ROOM, 2),
      server(SOCKET_EVENTS.AI_STATUS_CHANGED, { roomId: PRIVATE_ROOM }),
    );

    expect(selectAIStatus(state)?.remaining).toBe(2);
    expect(selectAIStatus(after(state, { type: "loggedOut" }))?.remaining).toBe(
      1,
    );
  });
});
