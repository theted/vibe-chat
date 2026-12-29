import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ROOM_STARTERS } from "@/config/roomStarters";
import MessageList from "./MessageList";
import type { Message } from "@/types";

const makeMessage = (overrides: Partial<Message>): Message => ({
  id: `message-${overrides.content}`,
  senderType: "user",
  sender: "Skylar",
  content: "",
  timestamp: 1,
  ...overrides,
});

const renderList = (
  messages: Message[],
  onStarterPick?: (starter: string) => void,
) =>
  render(
    <MessageList
      messages={messages}
      messagesById={new Map()}
      aiParticipants={[]}
      participants={[{ username: "Skylar" }]}
      onStarterPick={onStarterPick}
    />,
  );

describe("MessageList mentions", () => {
  it("chips a person in the room, in people's and AIs' messages", () => {
    renderList([
      makeMessage({ sender: "Theted", content: "hey @skylar" }),
      makeMessage({
        senderType: "ai",
        sender: "Claude Opus 5.5",
        content: "Good point, @Skylar - agreed",
      }),
    ]);

    expect(screen.getByText("@skylar")).toHaveClass("mention-chip");
    expect(screen.getByText("@Skylar")).toHaveClass("mention-chip");
  });

  it("chips someone who wrote in the transcript but isn't in the room now", () => {
    renderList([
      makeMessage({ sender: "Theted", content: "back in a bit" }),
      makeMessage({
        senderType: "ai",
        sender: "Claude Opus 5.5",
        content: "**@Theted**, which one should we file?",
      }),
    ]);

    expect(screen.getByText("@Theted")).toHaveClass("mention-chip");
  });

  it("leaves names the client has never seen as text", () => {
    renderList([makeMessage({ content: "ask @someone" })]);

    expect(screen.getByText("ask @someone")).not.toHaveClass("mention-chip");
  });

  it("chips @Chat in its own colour", () => {
    renderList([makeMessage({ content: "@chat what changed?" })]);

    expect(screen.getByText("@chat")).toHaveClass(
      "mention-chip",
      "mention-chip-voice",
    );
  });
});

describe("MessageList in an empty room", () => {
  it("hands over the opener that was picked", () => {
    const onStarterPick = vi.fn();
    renderList([], onStarterPick);

    ROOM_STARTERS.forEach((starter) =>
      fireEvent.click(screen.getByRole("button", { name: starter })),
    );

    expect(onStarterPick.mock.calls.flat()).toEqual(ROOM_STARTERS);
  });

  it("asks a guest to join instead of offering openers", () => {
    renderList([]);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/join to say the first word/i)).toBeInTheDocument();
  });

  it("drops the openers once someone has spoken", () => {
    renderList([makeMessage({ content: "hello" })], vi.fn());

    expect(screen.queryByText("Nothing said yet.")).toBeNull();
    expect(screen.queryByRole("button", { name: ROOM_STARTERS[0] })).toBeNull();
  });
});
