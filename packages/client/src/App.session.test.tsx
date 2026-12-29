import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import {
  AUTH_LOADING_TIMEOUT_MS,
  ERROR_BANNER_DURATION_MS,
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

  // The overlay lifts after a while even though the join is still to come, so
  // the login form can be used before the server is back
  it("doesn't join under a name that is still being typed", async () => {
    vi.useFakeTimers();
    renderApp({ savedUsername: "ada" });
    await advance(AUTH_LOADING_TIMEOUT_MS);

    await user(() => view().onUsernameChange("bo"));
    await connect();
    expect(joinEmits()).toEqual([]);

    await logIn("bob");
    expect(joinEmits()).toEqual([
      ["join-room", { username: "bob", roomId: "default" }],
    ]);
  });

  it("goes by the joined name when the form was edited meanwhile", async () => {
    vi.useFakeTimers();
    renderApp({ savedUsername: "ada" });
    await connect();
    await advance(AUTH_LOADING_TIMEOUT_MS);

    await user(() => view().onUsernameChange("ad"));
    expect(joinEmits()).toHaveLength(1);
    await receive("room-joined", { roomId: "default", topic: "t" });

    expect(view()).toMatchObject({ isAuthenticated: true, username: "ada" });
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
