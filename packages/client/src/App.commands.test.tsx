import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { act } from "react-dom/test-utils";
import { getParticipantById } from "./config/aiParticipants";
import type { AiParticipant } from "./config/aiParticipants";
import type { Message } from "./types";
import {
  AUTH_LOADING_TIMEOUT_MS,
  MESSAGE_ACK_TIMEOUT_MS,
  UNCONFIRMED_MESSAGE_GRACE_MS,
} from "./constants/chat";
import { SocketOfflineError } from "./services/SocketService";

const listeners: Record<string, (data: unknown) => void> = {};
const emitMock = vi.fn();
const emitWithAckMock = vi.fn();
const restartMock = vi.fn();

vi.mock("./hooks/useSocket", () => ({
  isSocketConnected: () => false,
  useSocket: () => ({
    on: (event: string, callback: (data: unknown) => void) => {
      listeners[event] = callback;
    },
    off: vi.fn(),
    emit: emitMock,
    emitWithAck: emitWithAckMock,
    restart: restartMock,
  }),
}));

vi.mock("./components/ToastContainer", () => ({
  default: () => <div data-testid="toast-container" />,
}));

vi.mock("./components/LoadingOverlay", () => ({
  default: ({ visible }: { visible: boolean }) =>
    visible ? <div data-testid="loading-overlay">Loading</div> : null,
}));

vi.mock("./components/ChatView", () => ({
  default: ({
    messages,
    onSendMessage,
    aiParticipants,
    onJoin,
    onUsernameChange,
    onLogout,
    onModelSelect,
    isPrivateChat,
    rejectedDraft,
    isRejoining,
  }: {
    messages: Message[];
    onSendMessage: (msg: string) => boolean;
    rejectedDraft?: { content: string } | null;
    isRejoining?: boolean;
    onJoin: (event: React.FormEvent<HTMLFormElement>) => void;
    onUsernameChange: (name: string) => void;
    onLogout: () => void;
    onModelSelect?: (ai: AiParticipant) => void;
    isPrivateChat?: boolean;
    // null until the server reports its roster; the real ChatView substitutes
    // the bundled catalogue as a placeholder in that window
    aiParticipants: AiParticipant[] | null;
  }) => (
    <div data-testid="chat-view">
      <span data-testid="message-count">{messages.length}</span>
      <span data-testid="last-message">
        {messages[messages.length - 1]?.content}
      </span>
      <span data-testid="ai-count">{aiParticipants?.length ?? "pending"}</span>
      <span data-testid="is-private">{String(Boolean(isPrivateChat))}</span>
      <span data-testid="rejected-draft">{rejectedDraft?.content}</span>
      <span data-testid="is-rejoining">{String(Boolean(isRejoining))}</span>
      {/* Uncontrolled, so it keeps its text only while this stays mounted */}
      <input data-testid="draft" defaultValue="" />
      <form data-testid="login-form" onSubmit={onJoin}>
        <input
          data-testid="username"
          onChange={(event) => onUsernameChange(event.target.value)}
        />
      </form>
      <button type="button" data-testid="logout" onClick={onLogout}>
        Log out
      </button>
      <button
        type="button"
        data-testid="pick-model"
        onClick={() => aiParticipants && onModelSelect?.(aiParticipants[0])}
      >
        Pick model
      </button>
      <button
        type="button"
        data-testid="command-clear"
        onClick={(event) => {
          event.currentTarget.dataset.sent = String(onSendMessage("/clear"));
        }}
      >
        Clear
      </button>
      <button
        type="button"
        data-testid="command-debug"
        onClick={(event) => {
          event.currentTarget.dataset.sent = String(onSendMessage("/debug"));
        }}
      >
        Debug
      </button>
      <button
        type="button"
        data-testid="command-unknown"
        onClick={(event) => {
          event.currentTarget.dataset.sent = String(onSendMessage("/shrug"));
        }}
      >
        Shrug
      </button>
      <button
        type="button"
        data-testid="command-clear-text"
        onClick={(event) => {
          event.currentTarget.dataset.sent = String(
            onSendMessage("/clear the typo"),
          );
        }}
      >
        Clear with text
      </button>
      <button
        type="button"
        data-testid="send-message"
        onClick={(event) => {
          event.currentTarget.dataset.sent = String(onSendMessage("hello"));
        }}
      >
        Send
      </button>
    </div>
  ),
}));

import App from "./App";

describe("App command handling", () => {
  beforeAll(() => {
    if (!window.matchMedia) {
      Object.defineProperty(window, "matchMedia", {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });
    }
  });

  beforeEach(() => {
    emitMock.mockReset();
    emitWithAckMock.mockReset();
    emitWithAckMock.mockResolvedValue({ ok: true });
    restartMock.mockReset();
    for (const key of Object.keys(listeners)) {
      delete listeners[key];
    }
    localStorage.clear();
  });

  const triggerEvent = async (event: string, payload: unknown) => {
    await waitFor(() => {
      expect(typeof listeners[event]).toBe("function");
    });
    await act(async () => {
      listeners[event](payload);
    });
  };

  const joinRoomWithMessages = async (
    messages: Message[] = [],
    aiParticipants: AiParticipant[] = [],
  ) => {
    await triggerEvent("recent-messages", { messages, participants: [] });
    await triggerEvent("room-joined", {
      participants: [],
      aiParticipants,
      topic: "General discussion",
    });
    await waitFor(() => {
      expect(screen.getByTestId("chat-view")).toBeInTheDocument();
    });
  };

  it("has the server clear the room, and empties it when told", async () => {
    const serverMessages: Message[] = [
      {
        id: "1",
        content: "Earlier message",
        sender: "test",
        senderType: "user",
        timestamp: Date.now(),
      },
    ];

    render(<App />);

    await joinRoomWithMessages(serverMessages);

    await waitFor(() => {
      expect(screen.getByTestId("message-count")).toHaveTextContent("1");
    });

    fireEvent.click(screen.getByTestId("command-clear"));

    expect(emitMock).toHaveBeenCalledWith("clear-room");
    expect(emitMock).not.toHaveBeenCalledWith(
      "user-message",
      expect.anything(),
    );
    // Nothing goes until the server says the room was cleared
    expect(screen.getByTestId("message-count")).toHaveTextContent("1");

    await triggerEvent("room-cleared", {
      roomId: "default",
      by: "Ada",
      timestamp: Date.now(),
    });

    await waitFor(() => {
      expect(screen.getByTestId("last-message")).toHaveTextContent(
        "Ada cleared the chat",
      );
    });
    expect(screen.getByTestId("message-count")).toHaveTextContent("1");
  });

  // The cache kept every room, private chats included, under one key and
  // every connect overwrote it anyway (dropped 2026-12-03)
  it("keeps no transcript in localStorage, and deletes an old one", async () => {
    localStorage.setItem(
      "ai-chat-messages",
      JSON.stringify([{ id: "old", content: "private words" }]),
    );

    render(<App />);
    await joinRoomWithMessages([
      {
        id: "1",
        content: "From the server",
        sender: "test",
        senderType: "user",
        timestamp: Date.now(),
      },
    ]);

    expect(screen.getByTestId("last-message")).toHaveTextContent(
      "From the server",
    );
    expect(localStorage.getItem("ai-chat-messages")).toBeNull();
  });

  it("shows the server's answer to /debug in the prompt viewer", async () => {
    render(<App />);
    await joinRoomWithMessages();

    fireEvent.click(screen.getByTestId("command-debug"));
    expect(emitMock).toHaveBeenCalledWith("get-last-prompt");

    await triggerEvent("last-prompt", {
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

  it("doesn't post an unknown command as a message", async () => {
    render(<App />);
    await joinRoomWithMessages();
    emitMock.mockClear();

    fireEvent.click(screen.getByTestId("command-unknown"));

    expect(emitMock).not.toHaveBeenCalled();
  });

  it("runs /clear only on its own", async () => {
    render(<App />);
    await joinRoomWithMessages();
    emitMock.mockClear();

    fireEvent.click(screen.getByTestId("command-clear-text"));

    expect(emitMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("command-clear-text").dataset.sent).toBe("false");
  });

  it("keeps an unknown command in the composer, and clears the rest", async () => {
    render(<App />);
    await joinRoomWithMessages();

    for (const id of ["command-unknown", "command-clear", "send-message"]) {
      fireEvent.click(screen.getByTestId(id));
    }

    expect(screen.getByTestId("command-unknown").dataset.sent).toBe("false");
    expect(screen.getByTestId("command-clear").dataset.sent).toBe("true");
    expect(screen.getByTestId("send-message").dataset.sent).toBe("true");
  });

  it("hands back a message the rate limit refused", async () => {
    render(<App />);
    await joinRoomWithMessages();

    await act(async () => {
      fireEvent.click(screen.getByTestId("send-message"));
    });
    await triggerEvent("error", { message: "Slow down" });
    expect(screen.getByTestId("rejected-draft")).toHaveTextContent("");

    emitWithAckMock.mockResolvedValueOnce({ ok: false, code: "RATE_LIMITED" });
    await act(async () => {
      fireEvent.click(screen.getByTestId("send-message"));
    });
    await triggerEvent("error", {
      message: "You can send 10 messages per hour.",
      code: "RATE_LIMITED",
    });
    expect(screen.getByTestId("rejected-draft")).toHaveTextContent("hello");
  });

  it("sends non-command messages through the socket", async () => {
    render(<App />);

    await joinRoomWithMessages();

    fireEvent.click(screen.getByTestId("send-message"));

    expect(emitWithAckMock).toHaveBeenCalledWith(
      "user-message",
      { content: "hello", clientMessageId: expect.any(String) },
      MESSAGE_ACK_TIMEOUT_MS,
    );
  });

  describe("message delivery", () => {
    const joinAsAda = async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await triggerEvent("connection-status", { connected: true });
      await triggerEvent("room-joined", { roomId: "default", topic: "t" });
    };

    const sentIds = () =>
      emitWithAckMock.mock.calls.map(
        ([, payload]) =>
          (payload as { clientMessageId: string }).clientMessageId,
      );
    const fromAda = (id: string) => ({
      id,
      content: "hello",
      sender: "ada",
      senderType: "user",
      timestamp: Date.now(),
      roomId: "default",
    });
    // The ack fails as the connection drops, then the rejoin brings history
    const dropAndRejoin = async (history: unknown[]) => {
      emitWithAckMock.mockRejectedValueOnce(
        new Error("socket has been disconnected"),
      );
      await act(async () => {
        fireEvent.click(screen.getByTestId("send-message"));
      });
      await triggerEvent("connection-status", { connected: false });
      await triggerEvent("connection-status", { connected: true });
      await triggerEvent("room-joined", { roomId: "default", topic: "t" });
      await triggerEvent("recent-messages", {
        roomId: "default",
        messages: history,
      });
    };

    it("hands back a message it couldn't send while offline", async () => {
      await joinAsAda();
      emitWithAckMock.mockRejectedValueOnce(
        new SocketOfflineError("user-message"),
      );

      fireEvent.click(screen.getByTestId("send-message"));

      await waitFor(() => {
        expect(screen.getByTestId("rejected-draft")).toHaveTextContent("hello");
      });
    });

    it("keeps a message that reached the room before its ack was lost", async () => {
      await joinAsAda();

      await dropAndRejoin([fromAda("posted")]);

      expect(screen.getByTestId("rejected-draft")).toHaveTextContent("");
    });

    it("hands back a message the room never got", async () => {
      await joinAsAda();
      // An earlier message with the same text is not this one
      await triggerEvent("new-message", fromAda("earlier"));

      await dropAndRejoin([fromAda("earlier")]);

      expect(screen.getByTestId("rejected-draft")).toHaveTextContent("hello");
    });

    it("sends a handed-back message again under its first id", async () => {
      await joinAsAda();
      await dropAndRejoin([]);

      await act(async () => {
        fireEvent.click(screen.getByTestId("send-message"));
      });

      const [first, resend] = sentIds();
      expect(resend).toBe(first);
    });

    it("gives a slow server time to post before handing a message back", async () => {
      await joinAsAda();
      vi.useFakeTimers();
      try {
        emitWithAckMock.mockRejectedValueOnce(
          new Error("operation has timed out"),
        );
        await act(async () => {
          fireEvent.click(screen.getByTestId("send-message"));
        });
        expect(screen.getByTestId("rejected-draft")).toHaveTextContent("");

        await act(async () => {
          vi.advanceTimersByTime(UNCONFIRMED_MESSAGE_GRACE_MS);
        });
        expect(screen.getByTestId("rejected-draft")).toHaveTextContent("hello");
      } finally {
        vi.useRealTimers();
      }
    });

    it("keeps a slow server's message once it shows up", async () => {
      await joinAsAda();
      vi.useFakeTimers();
      try {
        emitWithAckMock.mockRejectedValueOnce(
          new Error("operation has timed out"),
        );
        await act(async () => {
          fireEvent.click(screen.getByTestId("send-message"));
        });
        await act(async () => listeners["new-message"](fromAda("late")));

        await act(async () => {
          vi.advanceTimersByTime(UNCONFIRMED_MESSAGE_GRACE_MS);
        });
        expect(screen.getByTestId("rejected-draft")).toHaveTextContent("");
      } finally {
        vi.useRealTimers();
      }
    });

    it("hands back a message the server refused", async () => {
      await joinAsAda();
      emitWithAckMock.mockResolvedValueOnce({ ok: false });

      fireEvent.click(screen.getByTestId("send-message"));

      await waitFor(() => {
        expect(screen.getByTestId("rejected-draft")).toHaveTextContent("hello");
      });
    });

    it("keeps a message the server acknowledged", async () => {
      await joinAsAda();

      await act(async () => {
        fireEvent.click(screen.getByTestId("send-message"));
      });

      expect(screen.getByTestId("rejected-draft")).toHaveTextContent("");
    });

    // A server older than the ack never answers, but the message still posts
    it("trusts the message coming back when no ack does", async () => {
      await joinAsAda();
      let timeOut = (_error: Error) => {};
      emitWithAckMock.mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          timeOut = reject;
        }),
      );

      fireEvent.click(screen.getByTestId("send-message"));
      await triggerEvent("new-message", {
        id: "m1",
        content: "hello",
        sender: "ada",
        senderType: "user",
        timestamp: Date.now(),
        roomId: "default",
      });
      await act(async () => timeOut(new Error("operation has timed out")));

      expect(screen.getByTestId("rejected-draft")).toHaveTextContent("");
    });
  });

  it("uses server AI participants for chat view", async () => {
    render(<App />);

    const gpt5Participant = getParticipantById("OPENAI_GPT5_5");
    if (!gpt5Participant) {
      throw new Error("Missing OPENAI_GPT5_5 participant fixture");
    }

    await joinRoomWithMessages([], [gpt5Participant]);

    await waitFor(() => {
      expect(screen.getByTestId("ai-count")).toHaveTextContent("1");
    });
  });
  it("falls through to the app when the join never comes back", async () => {
    vi.useFakeTimers();
    try {
      localStorage.setItem("ai-chat-username", "saved-user");
      render(<App />);

      // Auto-join is emitted but the server never answers room-joined
      expect(screen.queryByTestId("chat-view")).toBeNull();

      await act(async () => {
        vi.advanceTimersByTime(AUTH_LOADING_TIMEOUT_MS);
      });

      expect(screen.getByTestId("chat-view")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      localStorage.clear();
    }
  });

  describe("session", () => {
    const AI: AiParticipant = {
      id: "OPENAI_GPT5_5",
      name: "GPT-5.5",
      alias: "gpt-5-5",
      provider: "OpenAI",
      status: "active",
      emoji: "🌍",
    };
    const PRIVATE_ROOM = `private:ada:${AI.id}`;
    const message = (content: string, roomId = "default"): Message => ({
      id: content,
      content,
      sender: "someone",
      senderType: "user",
      timestamp: Date.now(),
      roomId,
    });
    const joinEmits = () =>
      emitMock.mock.calls.filter(([event]) => event === "join-room");
    const connect = (connected = true) =>
      triggerEvent("connection-status", { connected });

    it("sends exactly one join when logging in by hand", async () => {
      render(<App />);
      await connect();
      await waitFor(() => screen.getByTestId("chat-view"));

      fireEvent.change(screen.getByTestId("username"), {
        target: { value: "ada" },
      });
      fireEvent.submit(screen.getByTestId("login-form"));
      await triggerEvent("room-joined", { roomId: "default", topic: "t" });

      expect(joinEmits()).toEqual([
        ["join-room", { username: "ada", roomId: "default" }],
      ]);
    });

    it("stops auto-joining once the server refuses the saved name", async () => {
      localStorage.setItem("ai-chat-username", "bad name");
      render(<App />);
      await connect();
      expect(joinEmits()).toHaveLength(1);

      await triggerEvent("error", { message: "Username must be..." });
      await waitFor(() => screen.getByTestId("chat-view"));
      fireEvent.change(screen.getByTestId("username"), {
        target: { value: "bad nam" },
      });
      fireEvent.change(screen.getByTestId("username"), {
        target: { value: "bad na" },
      });

      expect(joinEmits()).toHaveLength(1);
    });

    it("rejoins the private chat it was in after a dropped connection", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", {
        roomId: PRIVATE_ROOM,
        privateAiIds: [AI.id],
        aiParticipants: [AI],
      });

      await connect(false);
      await connect(true);

      expect(joinEmits().slice(-1)[0]).toEqual([
        "join-room",
        { username: "ada", roomId: PRIVATE_ROOM },
      ]);
    });

    it("keeps the chat, its draft and transcript through a dropped connection", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", {
        roomId: PRIVATE_ROOM,
        privateAiIds: [AI.id],
        aiParticipants: [AI],
      });
      await triggerEvent(
        "new-message",
        message("before the drop", PRIVATE_ROOM),
      );
      fireEvent.change(screen.getByTestId("draft"), {
        target: { value: "half a thought" },
      });

      await connect(false);
      expect(screen.getByTestId("is-rejoining")).toHaveTextContent("true");
      await connect(true);

      expect(joinEmits().slice(-1)[0]).toEqual([
        "join-room",
        { username: "ada", roomId: PRIVATE_ROOM },
      ]);
      expect(screen.queryByTestId("loading-overlay")).toBeNull();
      expect(screen.getByTestId("draft")).toHaveValue("half a thought");

      await triggerEvent("room-joined", {
        roomId: PRIVATE_ROOM,
        privateAiIds: [AI.id],
        aiParticipants: [AI],
      });

      expect(screen.getByTestId("is-rejoining")).toHaveTextContent("false");
      expect(screen.getByTestId("draft")).toHaveValue("half a thought");
      expect(screen.getByTestId("last-message")).toHaveTextContent(
        "before the drop",
      );
    });

    it("stays a guest, chat on screen, when the rejoin is refused", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", { roomId: "default", topic: "t" });

      await connect(false);
      await connect(true);
      await triggerEvent("error", { message: "Failed to join room" });

      expect(screen.getByTestId("is-rejoining")).toHaveTextContent("false");
      expect(screen.getByTestId("chat-view")).toBeInTheDocument();
      const joinsSoFar = joinEmits().length;
      await connect(false);
      await connect(true);
      expect(joinEmits()).toHaveLength(joinsSoFar);
    });

    it("keeps the chat on screen while switching rooms", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", {
        roomId: "default",
        aiParticipants: [AI],
      });

      fireEvent.click(screen.getByTestId("pick-model"));

      expect(joinEmits().slice(-1)[0]?.[1]).toMatchObject({
        roomId: PRIVATE_ROOM,
      });
      expect(screen.queryByTestId("loading-overlay")).toBeNull();
      expect(screen.getByTestId("chat-view")).toBeInTheDocument();
    });

    it("reconnects as a guest on logout", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", {
        roomId: PRIVATE_ROOM,
        privateAiIds: [AI.id],
        aiParticipants: [AI],
      });

      fireEvent.click(screen.getByTestId("logout"));

      expect(restartMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("is-private")).toHaveTextContent("false");
      expect(localStorage.getItem("ai-chat-username")).toBeNull();
    });

    it("never shows a guest another room's messages", async () => {
      render(<App />);
      await connect();
      await triggerEvent("recent-messages", {
        roomId: "default",
        messages: [message("main")],
      });

      await triggerEvent("preview-message", {
        roomId: PRIVATE_ROOM,
        message: message("secret", PRIVATE_ROOM),
      });
      await triggerEvent("preview-message", {
        roomId: "default",
        message: message("public"),
      });

      expect(screen.getByTestId("message-count")).toHaveTextContent("2");
      expect(screen.getByTestId("last-message")).toHaveTextContent("public");
    });

    it("ignores history and messages for a room it has left", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", {
        roomId: PRIVATE_ROOM,
        privateAiIds: [AI.id],
        aiParticipants: [AI],
      });
      await triggerEvent("recent-messages", {
        roomId: PRIVATE_ROOM,
        messages: [message("ours", PRIVATE_ROOM)],
      });

      await triggerEvent("recent-messages", {
        roomId: "default",
        messages: [message("late main 1"), message("late main 2")],
      });
      await triggerEvent("new-message", message("late main 3"));

      expect(screen.getByTestId("message-count")).toHaveTextContent("1");
      expect(screen.getByTestId("last-message")).toHaveTextContent("ours");
    });

    it("drops a model from the roster when the server does", async () => {
      localStorage.setItem("ai-chat-username", "ada");
      render(<App />);
      await connect();
      await triggerEvent("room-joined", {
        roomId: "default",
        aiParticipants: [AI, { ...AI, id: "OTHER", alias: "other" }],
      });
      expect(screen.getByTestId("ai-count")).toHaveTextContent("2");

      await triggerEvent("ai-participants", [AI]);

      expect(screen.getByTestId("ai-count")).toHaveTextContent("1");
    });
  });
});
