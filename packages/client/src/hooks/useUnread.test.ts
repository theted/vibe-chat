import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useUnread } from "./useUnread";
import type { Message } from "@/types";

const message = (id: string, sender = "Claude"): Message => ({
  id,
  sender,
  senderType: sender === "Ada" ? "user" : "ai",
  content: id,
  timestamp: 0,
});

const render = (messages: Message[]) =>
  renderHook(
    (props: { messages: Message[]; isScrolledUp: boolean }) =>
      useUnread(props.messages, props.isScrolledUp, "Ada"),
    { initialProps: { messages, isScrolledUp: false } },
  );

describe("useUnread", () => {
  it("collects others' messages that arrive while scrolled up", () => {
    const first = [message("1")];
    const { result, rerender } = render(first);

    rerender({ messages: first, isScrolledUp: true });
    const later = [...first, message("2"), message("3", "Ada")];
    rerender({ messages: later, isScrolledUp: true });
    expect(result.current.unread.map(({ id }) => id)).toEqual(["2"]);

    rerender({ messages: later, isScrolledUp: false });
    expect(result.current.unread).toEqual([]);
    // Arrived: the line still shows where the new part began
    expect(result.current.dividerId).toBe("2");

    rerender({ messages: later, isScrolledUp: true });
    expect(result.current.dividerId).toBeNull();
  });

  it("counts nothing once the transcript is another room's", () => {
    const first = [message("1")];
    const { result, rerender } = render(first);

    rerender({ messages: first, isScrolledUp: true });
    rerender({ messages: [message("9")], isScrolledUp: true });
    expect(result.current.unread).toEqual([]);
  });
});
