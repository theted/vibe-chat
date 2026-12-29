import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { JOIN_REFUSED_FOR_NOW } from "@ai-chat/ai-configs";
import {
  AUTH_LOADING_TIMEOUT_MS,
  ERROR_BANNER_DURATION_MS,
  REJOIN_RETRY_DELAYS_MS,
} from "./constants/chat";
import {
  AI,
  PRIVATE_ROOM,
  PRIVATE_ROOM_JOINED,
  advance,
  connect,
  deliver,
  joinAs,
  joinEmits,
  logIn,
  message,
  receive,
  renderApp,
  socket,
  toasts,
  transcript,
  user,
  view,
} from "./test/appHarness";

const isOverlayShown = () => Boolean(screen.queryByTestId("loading-overlay"));
const typeDraft = (text: string) =>
  fireEvent.change(screen.getByTestId("draft"), { target: { value: text } });
const lastJoin = () => joinEmits().slice(-1)[0]?.[1];

describe("signing in", () => {
  it("shows a first-time visitor the app as a guest", async () => {
    renderApp();
    await connect();

    expect(isOverlayShown()).toBe(false);
    expect(view().isAuthenticated).toBe(false);
    expect(view().connectionStatus.connected).toBe(true);
    expect(joinEmits()).toEqual([]);
  });

  it("joins a returning visitor under cover, once connected", async () => {
    renderApp({ savedUsername: "ada" });
    expect(joinEmits()).toEqual([]);

    await connect();
    expect(joinEmits()).toEqual([
      ["join-room", { username: "ada", roomId: "default" }],
    ]);
    expect(isOverlayShown()).toBe(true);

    await receive("room-joined", { roomId: "default", topic: "Small talk" });
    expect(isOverlayShown()).toBe(false);
    expect(view()).toMatchObject({
      isAuthenticated: true,
      username: "ada",
      roomInfo: { topic: "Small talk" },
    });
  });

  it("falls through to the app when the join never comes back", async () => {
    vi.useFakeTimers();
    renderApp({ savedUsername: "saved-user" });
    expect(screen.queryByTestId("chat-view")).toBeNull();

    await advance(AUTH_LOADING_TIMEOUT_MS);

    expect(view().isAuthenticated).toBe(false);
  });

  it("sends exactly one join when logging in by hand", async () => {
    renderApp();
    await connect();

    await logIn(" ada ");
    expect(isOverlayShown()).toBe(true);
    await receive("room-joined", { roomId: "default", topic: "t" });

    expect(joinEmits()).toEqual([
      ["join-room", { username: "ada", roomId: "default" }],
    ]);
    expect(localStorage.getItem("ai-chat-username")).toBe("ada");
  });

  // The reader's own messages are told by their sender, which is the name
  // the server took: without the spaces
  it("goes by the name it joined under", async () => {
    renderApp();
    await connect();

    await logIn(" ada ");
    await receive("room-joined", { roomId: "default", topic: "t" });

    expect(view().username).toBe("ada");
  });

  it("doesn't join under an empty name", async () => {
    renderApp();
    await connect();

    await logIn("   ");

    expect(joinEmits()).toEqual([]);
    expect(isOverlayShown()).toBe(false);
  });

  it("stops auto-joining once the server refuses the saved name", async () => {
    renderApp({ savedUsername: "bad name" });
    await connect();
    expect(joinEmits()).toHaveLength(1);

    await receive("error", { message: "Username must be..." });
    expect(isOverlayShown()).toBe(false);
    await user(() => view().onUsernameChange("bad nam"));
    await user(() => view().onUsernameChange("bad na"));

    expect(joinEmits()).toHaveLength(1);
    expect(view().username).toBe("bad na");
  });

  it("shows a server error above the composer for a while", async () => {
    await joinAs("ada");
    vi.useFakeTimers();

    await receive("error", { message: "Slow down" });
    expect(view().error).toBe("Slow down");
    expect(toasts()).toEqual(["Slow down"]);
    // An error is not a refused join unless one is waiting for its answer
    expect(view().isAuthenticated).toBe(true);

    await advance(ERROR_BANNER_DURATION_MS);
    expect(view().error).toBeNull();
  });

  it("clears the error once a join lands", async () => {
    await joinAs("ada");
    await receive("error", { message: "Slow down" });

    await receive("room-joined", { roomId: "default", topic: "t" });

    expect(view().error).toBeNull();
  });
});

describe("a dropped connection", () => {
  it("rejoins the private chat it was in", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);

    await connect(false);
    await connect(true);

    expect(joinEmits().slice(-1)[0]).toEqual([
      "join-room",
      { username: "ada", roomId: PRIVATE_ROOM },
    ]);
  });

  it("rejoins after a login by hand too", async () => {
    renderApp();
    await connect();
    await logIn("ada");
    await receive("room-joined", { roomId: "default", topic: "t" });

    await connect(false);
    await connect(true);

    expect(joinEmits()).toHaveLength(2);
  });

  it("keeps the chat, its draft and transcript", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);
    await receive(
      "new-message",
      message("before the drop", { roomId: PRIVATE_ROOM }),
    );
    typeDraft("half a thought");

    await connect(false);
    expect(view().isRejoining).toBe(true);
    expect(view().connectionStatus.connected).toBe(false);
    await connect(true);

    expect(lastJoin()).toEqual({ username: "ada", roomId: PRIVATE_ROOM });
    expect(isOverlayShown()).toBe(false);
    expect(screen.getByTestId("draft")).toHaveValue("half a thought");

    await receive("room-joined", PRIVATE_ROOM_JOINED);

    expect(view().isRejoining).toBe(false);
    expect(view().isPrivateChat).toBe(true);
    expect(screen.getByTestId("draft")).toHaveValue("half a thought");
    expect(transcript()).toEqual(["before the drop"]);
  });

  it("doesn't mark a guest as rejoining", async () => {
    renderApp();
    await connect();

    await connect(false);

    expect(view().isRejoining).toBe(false);
  });

  it("stays a guest, chat on screen, when the rejoin is refused", async () => {
    await joinAs("ada");
    typeDraft("half a thought");

    await connect(false);
    await connect(true);
    await receive("error", { message: "Failed to join room" });

    expect(view().isRejoining).toBe(false);
    expect(view().isAuthenticated).toBe(false);
    expect(view().error).toBe("Failed to join room");
    expect(screen.getByTestId("draft")).toHaveValue("half a thought");
    const joinsSoFar = joinEmits().length;
    await connect(false);
    await connect(true);
    expect(joinEmits()).toHaveLength(joinsSoFar);
  });

  it("shows the main room, not the private chat, when the rejoin is refused", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);
    await receive(
      "new-message",
      message("private words", { roomId: PRIVATE_ROOM }),
    );

    await connect(false);
    await connect(true);
    // What the server sends a socket that connects, before it joins a room
    await receive("recent-messages", { messages: [message("main room talk")] });
    await receive("error", { message: "Failed to join room" });
    await receive("preview-message", {
      roomId: "default",
      message: message("more main room talk"),
    });

    expect(transcript()).toEqual(["main room talk", "more main room talk"]);
    expect(view()).toMatchObject({
      isAuthenticated: false,
      isPrivateChat: false,
      roomInfo: { topic: "General discussion" },
    });
  });

  describe("when the rejoin is refused for now", () => {
    const refuseForNow = () =>
      receive("error", { message: "full", code: JOIN_REFUSED_FOR_NOW });
    /** Joined, dropped and reconnected, with the rejoin sent. */
    const rejoining = async () => {
      await joinAs("ada");
      vi.useFakeTimers();
      await connect(false);
      await connect(true);
      expect(joinEmits()).toHaveLength(2);
    };

    it("tries again before settling for guest", async () => {
      await rejoining();

      for (const [attempt, delay] of REJOIN_RETRY_DELAYS_MS.entries()) {
        await refuseForNow();
        // Still waiting: no error yet, and not a guest
        expect(view()).toMatchObject({ error: null, isRejoining: true });
        await advance(delay - 1);
        expect(joinEmits()).toHaveLength(attempt + 2);
        await advance(1);
        expect(joinEmits()).toHaveLength(attempt + 3);
      }
      expect(lastJoin()).toEqual({ username: "ada", roomId: "default" });

      await refuseForNow();
      expect(view()).toMatchObject({
        error: "full",
        isRejoining: false,
        isAuthenticated: false,
      });
    });

    it("only waits for a refusal that may pass", async () => {
      await rejoining();

      await receive("error", { message: "Username must be..." });

      expect(view().isAuthenticated).toBe(false);
    });

    it("lands in the room when a later try is taken", async () => {
      await rejoining();
      await refuseForNow();
      await advance(REJOIN_RETRY_DELAYS_MS[0]);

      await receive("room-joined", { roomId: "default", topic: "t" });

      expect(view()).toMatchObject({
        isRejoining: false,
        isAuthenticated: true,
      });
    });

    it("stops trying after logging out", async () => {
      await rejoining();
      await refuseForNow();

      await user(() => view().onLogout());
      await advance(60_000);

      expect(joinEmits()).toHaveLength(2);
    });

    it("stops trying when the connection drops again", async () => {
      await rejoining();
      await refuseForNow();

      await connect(false);
      await advance(60_000);

      expect(joinEmits()).toHaveLength(2);
    });

    it("starts counting afresh after the next drop", async () => {
      await rejoining();
      for (const delay of REJOIN_RETRY_DELAYS_MS) {
        await refuseForNow();
        await advance(delay);
      }

      await connect(false);
      await connect(true);
      await refuseForNow();

      expect(view().isAuthenticated).toBe(true);
    });
  });
});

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
});

describe("logging out", () => {
  it("reconnects as a guest", async () => {
    await joinAs("ada", PRIVATE_ROOM_JOINED);

    await user(() => view().onLogout());

    expect(socket.restart).toHaveBeenCalledTimes(1);
    expect(view()).toMatchObject({
      isAuthenticated: false,
      isPrivateChat: false,
      username: "",
      roomInfo: { topic: "General discussion" },
    });
    expect(localStorage.getItem("ai-chat-username")).toBeNull();
  });

  it("isn't taken for a dropped connection", async () => {
    await joinAs("ada");
    // restart() raises the disconnect at once, before anything re-renders
    socket.restart.mockImplementation(() => {
      deliver("connection-status", { connected: false });
      deliver("connection-status", { connected: true });
    });

    await user(() => view().onLogout());

    expect(view().isRejoining).toBe(false);
    expect(joinEmits()).toHaveLength(1);
  });

  it("shows the main room again, and nothing of the private chat", async () => {
    renderApp();
    await connect();
    await receive("recent-messages", { messages: [message("main room talk")] });
    await logIn("ada");
    await receive("room-joined", { roomId: "default", aiParticipants: [AI] });
    await user(() => view().onModelSelect?.(AI));
    await receive("room-joined", PRIVATE_ROOM_JOINED);
    await receive("recent-messages", {
      roomId: PRIVATE_ROOM,
      messages: [message("private history", { roomId: PRIVATE_ROOM })],
    });
    await receive(
      "new-message",
      message("private words", { roomId: PRIVATE_ROOM }),
    );
    await receive("user-typing-start", { username: "bob" });
    await receive("error", { message: "Slow down" });

    await user(() => view().onLogout());

    expect(transcript()).toEqual([]);
    expect(view()).toMatchObject({ typingUsers: [], error: null });

    // The reconnect brings the main room back
    await receive("recent-messages", { messages: [message("main room talk")] });
    expect(transcript()).toEqual(["main room talk"]);
  });
});
