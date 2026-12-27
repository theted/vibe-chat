import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "@/constants/storage";
import { useChatTip } from "@/hooks/useChatTip";
import ChatTip from "./ChatTip";

describe("ChatTip", () => {
  it("explains @Chat in text a composer can point at", () => {
    render(<ChatTip id="tip" onDismiss={() => undefined} />);

    expect(
      screen.getByRole("complementary", { name: "About @Chat" }),
    ).toBeInTheDocument();
    expect(document.getElementById("tip")).toHaveTextContent(
      "file a GitHub issue",
    );
  });

  it("is dismissed by its button and by Escape", () => {
    const onDismiss = vi.fn();
    render(<ChatTip id="tip" onDismiss={onDismiss} />);
    const button = screen.getByRole("button", { name: "Got it" });

    fireEvent.click(button);
    fireEvent.keyDown(button, { key: "Escape" });

    expect(onDismiss).toHaveBeenCalledTimes(2);
  });
});

describe("useChatTip", () => {
  beforeEach(() => localStorage.clear());

  it("shows until dismissed, then stays away", () => {
    const first = renderHook(() => useChatTip());
    expect(first.result.current.isDismissed).toBe(false);
    act(() => first.result.current.dismiss());

    const later = renderHook(() => useChatTip());
    expect(later.result.current.isDismissed).toBe(true);
  });

  it("is settled by mentioning @Chat, and by nothing like it", () => {
    const { result } = renderHook(() => useChatTip());

    act(() => result.current.noticeMessage("@chatgpt hi, me@chat.dev"));
    expect(result.current.isDismissed).toBe(false);
    act(() => result.current.noticeMessage("hey @Chat, what is this?"));

    expect(result.current.isDismissed).toBe(true);
    expect(
      localStorage.getItem(STORAGE_KEYS.CHAT_TIP_DISMISSED),
    ).not.toBeNull();
  });
});
