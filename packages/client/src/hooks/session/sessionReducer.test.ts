import { describe, expect, it } from "vitest";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { MAX_LOADED_MESSAGES } from "@/constants/chat";
import { CONNECTION_STATUS_EVENT } from "@/services/SocketService";
import type { AiParticipant } from "@/config/aiParticipants";
import type { Message } from "@/types";
import {
  SERVER_EVENTS,
  sessionReducer,
  type ServerEvent,
  type SessionAction,
} from "./sessionReducer";
import {
  createInitialSession,
  selectAIStatus,
  selectRoomView,
  type SessionState,
} from "./sessionState";

const PRIVATE_ROOM = "private:ada:MODEL";
const AI: AiParticipant = {
  id: "MODEL",
  name: "Model",
  alias: "model",
  provider: "Lab",
  status: "active",
  emoji: "🤖",
};

const server = (event: ServerEvent, payload?: unknown): SessionAction => ({
  type: "serverEvent",
  event,
  payload,
});
const after = (state: SessionState, ...actions: SessionAction[]) =>
  actions.reduce(sessionReducer, state);

const message = (content: string, roomId?: string): Message => ({
  id: content,
  content,
  sender: "someone",
  senderType: "user",
  timestamp: 1,
  roomId,
});
const history = (roomId: string | undefined, ...contents: string[]) =>
  server(SOCKET_EVENTS.RECENT_MESSAGES, {
    roomId,
    messages: contents.map((content) => message(content, roomId)),
  });
const live = (content: string, roomId?: string) =>
  server(SOCKET_EVENTS.NEW_MESSAGE, message(content, roomId));
const preview = (content: string, roomId = "default") =>
  server(SOCKET_EVENTS.PREVIEW_MESSAGE, {
    roomId,
    message: message(content, roomId),
  });
const roomJoined = (roomId = "default", extra: object = {}) =>
  server(SOCKET_EVENTS.ROOM_JOINED, { roomId, topic: "t", ...extra });
const connection = (connected: boolean) =>
  server(CONNECTION_STATUS_EVENT, { connected });
const shown = (state: SessionState) =>
  selectRoomView(state).messages.map(({ content }) => content);

/** Connected, with the saved-name check done and nobody logged in. */
const guest = after(createInitialSession(true), {
  type: "savedUsernameLoaded",
  username: null,
});
const joinedAs = (username: string, roomId = "default") =>
  after(
    guest,
    { type: "usernameChanged", username },
    { type: "joinRequested", roomId },
    roomJoined(roomId),
  );
const ada = joinedAs("ada");
const adaInPrivate = after(
  joinedAs("ada", PRIVATE_ROOM),
  history(PRIVATE_ROOM, "private words"),
);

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
