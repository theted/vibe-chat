import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScrollToBottom } from "./useScrollToBottom";

const setup = () => {
  const container = document.createElement("div");
  const geometry = { scrollTop: 600, scrollHeight: 1000 };
  Object.defineProperties(container, {
    clientHeight: { get: () => 400 },
    scrollHeight: { get: () => geometry.scrollHeight },
    scrollTop: { get: () => geometry.scrollTop },
  });
  const ref = { current: container };
  const end = { current: document.createElement("div") };
  end.current.scrollIntoView = vi.fn();
  const { result, unmount } = renderHook(() => useScrollToBottom(ref, end));
  const scroll = (scrollTop: number) => {
    geometry.scrollTop = scrollTop;
    act(() => {
      container.dispatchEvent(new Event("scroll"));
    });
  };
  return { result, geometry, scroll, unmount };
};

describe("useScrollToBottom", () => {
  it("keeps following while the view is still travelling down to a tall message", () => {
    const { result, geometry, scroll } = setup();
    scroll(600);

    // A long answer lands and the smooth scroll to it starts
    geometry.scrollHeight = 2000;
    scroll(700);
    scroll(900);

    expect(result.current.showScrollButton).toBe(false);
  });

  it("stops following once the reader scrolls up", () => {
    const { result, scroll } = setup();
    scroll(600);
    scroll(300);

    expect(result.current.showScrollButton).toBe(true);

    // Scrolling back down part of the way is not following again
    scroll(400);
    expect(result.current.showScrollButton).toBe(true);
    scroll(600);
    expect(result.current.showScrollButton).toBe(false);
  });

  it("stops following when content grows under a still reader", () => {
    const { result, geometry, scroll } = setup();
    scroll(600);

    geometry.scrollHeight = 2000;
    act(() => result.current.syncFollowing());

    expect(result.current.showScrollButton).toBe(true);
    scroll(1600);
    expect(result.current.showScrollButton).toBe(false);
  });

  describe("after a jump to the latest message", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const jumpFromFarUp = () => {
      vi.useFakeTimers();
      const view = setup();
      view.scroll(600);
      view.scroll(100);
      act(() => view.result.current.scrollToBottom());
      return view;
    };

    it("follows again, though the view may still be on its way", () => {
      const { result, scroll } = jumpFromFarUp();
      scroll(200);

      act(() => vi.runAllTimers());

      expect(result.current.showScrollButton).toBe(false);
    });

    it("doesn't follow a reader who scrolls back up straight away", () => {
      const { result, scroll } = jumpFromFarUp();
      scroll(300);
      scroll(150);

      act(() => vi.runAllTimers());

      expect(result.current.showScrollButton).toBe(true);
    });

    it("leaves no timer behind when the chat goes away", () => {
      const { unmount } = jumpFromFarUp();

      unmount();

      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
