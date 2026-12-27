import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JOIN_REFUSED_FOR_NOW, SOCKET_EVENTS } from "@ai-chat/ai-configs";
import { REJOIN_RETRY_DELAYS_MS } from "@/constants/chat";
import { CONNECTION_STATUS_EVENT } from "@/services/SocketService";
import { useSocketEvents } from "./useSocketEvents";

type Options = Parameters<typeof useSocketEvents>[0];

/** A joined client whose connection has just dropped and come back. */
const setup = () => {
  const handlers = new Map<string, (data: unknown) => void>();
  const emit = vi.fn();
  const setIsJoined = vi.fn();
  const known: Record<string, unknown> = {
    on: (event: string, handler: (data: unknown) => void) =>
      handlers.set(event, handler),
    off: () => {},
    emit,
    setIsJoined,
    isJoinedRef: { current: true },
    usernameRef: { current: "Ada" },
  };
  const spies: Record<string, unknown> = {};
  const options = new Proxy(known, {
    get: (target, key: string) => target[key] ?? (spies[key] ??= vi.fn()),
  }) as unknown as Options;
  const { result } = renderHook(() => useSocketEvents(options));
  const receive = (event: string, data: unknown) =>
    act(() => handlers.get(event)?.(data));

  receive(CONNECTION_STATUS_EVENT, { connected: false });
  receive(CONNECTION_STATUS_EVENT, { connected: true });
  act(() => result.current.joinRoom("Ada"));

  const joins = () =>
    emit.mock.calls.filter(([event]) => event === SOCKET_EVENTS.JOIN_ROOM);
  const refuse = () =>
    receive(SOCKET_EVENTS.ERROR, {
      message: "full",
      code: JOIN_REFUSED_FOR_NOW,
    });
  return { result, receive, joins, refuse, setIsJoined };
};

describe("a rejoin that is refused for now", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is tried again before settling for guest", () => {
    const { joins, refuse, setIsJoined } = setup();

    REJOIN_RETRY_DELAYS_MS.forEach((delay, attempt) => {
      refuse();
      act(() => vi.advanceTimersByTime(delay));
      expect(joins()).toHaveLength(attempt + 2);
    });
    expect(setIsJoined).not.toHaveBeenCalled();

    refuse();
    expect(setIsJoined).toHaveBeenCalledWith(false);
  });

  it("is not retried after logging out or dropping again", () => {
    for (const stop of ["logout", "drop"]) {
      const { result, receive, joins, refuse } = setup();
      refuse();
      if (stop === "logout") act(() => result.current.cancelRejoin());
      else receive(CONNECTION_STATUS_EVENT, { connected: false });

      act(() => vi.advanceTimersByTime(60_000));

      expect(joins()).toHaveLength(1);
    }
  });
});
