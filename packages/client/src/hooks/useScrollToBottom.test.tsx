import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
  const { result } = renderHook(() => useScrollToBottom(ref, end));
  const scroll = (scrollTop: number) => {
    geometry.scrollTop = scrollTop;
    act(() => {
      container.dispatchEvent(new Event("scroll"));
    });
  };
  return { result, geometry, scroll };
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
});
