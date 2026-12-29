/**
 * Shared harness for the App tests: renders <App /> against a fake socket
 * and a stand-in ChatView that records the props App hands it.
 *
 * Importing this file installs the mocks, so a test file imports nothing
 * from App itself. State is reset before every test.
 */

import { act, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, vi } from "vitest";
import type ChatView from "@/components/ChatView";
import type { AiParticipant } from "@/config/aiParticipants";
import { STORAGE_KEYS } from "@/constants/storage";
import type { Message, Toast } from "@/types";

type ChatViewProps = ComponentProps<typeof ChatView>;
type Listener = (data: unknown) => void;

const fake = vi.hoisted(() => {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  return {
    listeners,
    // One object with stable callbacks, like the real hook: new functions on
    // every render would re-run every subscribe effect each time
    socket: {
      on: (event: string, listener: (data: unknown) => void) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event)?.add(listener);
      },
      off: (event: string, listener: (data: unknown) => void) => {
        listeners.get(event)?.delete(listener);
      },
      emit: vi.fn(),
      emitWithAck: vi.fn(),
      restart: vi.fn(),
    },
    chatView: { props: null as unknown },
    toasts: { current: [] as unknown[] },
  };
});

vi.mock("@/hooks/useSocket", () => ({
  isSocketConnected: () => false,
  useSocket: () => fake.socket,
}));

vi.mock("@/components/ToastContainer", () => ({
  default: ({ toasts }: { toasts: Toast[] }) => {
    fake.toasts.current = toasts;
    return null;
  },
}));

vi.mock("@/components/LoadingOverlay", () => ({
  default: ({ visible }: { visible: boolean }) =>
    visible ? <div data-testid="loading-overlay" /> : null,
}));

vi.mock("@/components/ChatView", () => ({
  default: (props: ChatViewProps) => {
    fake.chatView.props = props;
    return (
      <div data-testid="chat-view">
        {/* Uncontrolled, so it keeps its text only while this stays mounted */}
        <input data-testid="draft" defaultValue="" />
      </div>
    );
  },
}));

// After the mocks: vitest hoists them above this import
import App from "@/App";

export const socket = fake.socket;

beforeEach(() => {
  socket.emit.mockReset();
  socket.emitWithAck.mockReset();
  socket.emitWithAck.mockResolvedValue({ ok: true });
  socket.restart.mockReset();
  fake.listeners.clear();
  fake.chatView.props = null;
  fake.toasts.current = [];
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Render the app; with `savedUsername`, as a returning visitor. */
export const renderApp = ({
  savedUsername,
}: { savedUsername?: string } = {}) => {
  if (savedUsername) {
    localStorage.setItem(STORAGE_KEYS.USERNAME, savedUsername);
  }
  return render(<App />);
};

/** The props App last gave ChatView. */
export const view = (): ChatViewProps => {
  if (!screen.queryByTestId("chat-view")) {
    throw new Error("ChatView is not on screen");
  }
  return fake.chatView.props as ChatViewProps;
};

/** Messages of the toasts on screen. */
export const toasts = (): string[] =>
  (fake.toasts.current as Toast[]).map(({ message }) => message);

/** Hand an event to the app's listeners, there and then. */
export const deliver = (event: string, payload?: unknown) => {
  [...(fake.listeners.get(event) ?? [])].forEach((listener: Listener) =>
    listener(payload),
  );
};

/** The server (or the socket) sends an event, and the app reacts to it. */
export const receive = (event: string, payload?: unknown) =>
  act(async () => deliver(event, payload));

export const connect = (connected = true) =>
  receive("connection-status", { connected });

/** Run something the user does (a prop callback), flushing what follows. */
export const user = <T,>(action: () => T): Promise<T> =>
  act(async () => action());

/** Let fake time pass, with the app reacting to whatever fires. */
export const advance = (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
  });

export const send = (content = "hello", replyToMessageId?: string) =>
  user(() => view().onSendMessage(content, replyToMessageId));

/** Type a name into the login form and submit it. */
export const logIn = async (username: string) => {
  await user(() => view().onUsernameChange(username));
  await user(() =>
    view().onJoin({
      preventDefault: () => {},
    } as React.FormEvent<HTMLFormElement>),
  );
};

/** A returning visitor whose join the server has accepted. */
export const joinAs = async (
  username: string,
  room: Record<string, unknown> = {},
) => {
  renderApp({ savedUsername: username });
  await connect();
  await receive("room-joined", { roomId: "default", topic: "t", ...room });
};

export const joinEmits = () =>
  socket.emit.mock.calls.filter(([event]) => event === "join-room");

export const sentMessageIds = (): string[] =>
  socket.emitWithAck.mock.calls.map(
    ([, payload]) => (payload as { clientMessageId: string }).clientMessageId,
  );

export const AI: AiParticipant = {
  id: "OPENAI_GPT5_5",
  name: "GPT-5.5",
  alias: "gpt-5-5",
  provider: "OpenAI",
  status: "active",
  emoji: "🌍",
};

export const PRIVATE_ROOM = `private:ada:${AI.id}`;
export const PRIVATE_ROOM_JOINED = {
  roomId: PRIVATE_ROOM,
  privateAiIds: [AI.id],
  aiParticipants: [AI],
};

/** A message in a room; its content doubles as its id. */
export const message = (
  content: string,
  overrides: Partial<Message> = {},
): Message => ({
  id: content,
  content,
  sender: "someone",
  senderType: "user",
  timestamp: Date.now(),
  roomId: "default",
  ...overrides,
});

/** What the transcript on screen says, top to bottom. */
export const transcript = (): string[] =>
  view().messages.map(({ content }) => content);
