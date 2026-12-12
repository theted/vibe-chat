import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TYPING_INACTIVITY_TIMEOUT_MS,
  useTypingSignal,
} from "./useTypingSignal";

describe("useTypingSignal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = () => {
    const onTypingStart = vi.fn();
    const onTypingStop = vi.fn();
    const hook = renderHook(() =>
      useTypingSignal({ onTypingStart, onTypingStop }),
    );
    return { ...hook, onTypingStart, onTypingStop };
  };

  it("stops after a pause that followed a single keystroke", () => {
    const { result, onTypingStart, onTypingStop } = setup();

    act(() => result.current.signalActivity("h"));
    act(() => vi.advanceTimersByTime(TYPING_INACTIVITY_TIMEOUT_MS));

    expect(onTypingStart).toHaveBeenCalledTimes(1);
    expect(onTypingStop).toHaveBeenCalledTimes(1);
  });

  it("starts once while typing continues", () => {
    const { result, onTypingStart, onTypingStop } = setup();

    for (const value of ["h", "he", "hel", "hell"]) {
      act(() => result.current.signalActivity(value));
      act(() => vi.advanceTimersByTime(TYPING_INACTIVITY_TIMEOUT_MS / 2));
    }

    expect(onTypingStart).toHaveBeenCalledTimes(1);
    expect(onTypingStop).not.toHaveBeenCalled();
  });

  it("stops at once when the field is emptied or the message sent", () => {
    const { result, onTypingStop } = setup();

    act(() => result.current.signalActivity("hi"));
    act(() => result.current.signalActivity(""));
    act(() => result.current.signalActivity("again"));
    act(() => result.current.stopTyping());
    act(() => vi.advanceTimersByTime(TYPING_INACTIVITY_TIMEOUT_MS));

    expect(onTypingStop).toHaveBeenCalledTimes(2);
  });

  it("tells the room on unmount mid-sentence", () => {
    const { result, unmount, onTypingStop } = setup();

    act(() => result.current.signalActivity("half a thou"));
    unmount();

    expect(onTypingStop).toHaveBeenCalledTimes(1);
  });
});
