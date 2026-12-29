import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { JOIN_REFUSED_FOR_NOW } from "@ai-chat/ai-configs";
import { REJOIN_RETRY_DELAYS_MS } from "./constants/chat";
import {
  PRIVATE_ROOM,
  PRIVATE_ROOM_JOINED,
  advance,
  connect,
  joinAs,
  joinEmits,
  logIn,
  message,
  receive,
  renderApp,
  transcript,
  user,
  view,
} from "./test/appHarness";

const isOverlayShown = () => Boolean(screen.queryByTestId("loading-overlay"));
const typeDraft = (text: string) =>
  fireEvent.change(screen.getByTestId("draft"), { target: { value: text } });
const lastJoin = () => joinEmits().slice(-1)[0]?.[1];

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
