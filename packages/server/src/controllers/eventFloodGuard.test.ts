import { describe, expect, it } from "bun:test";

import {
  SOCKET_EVENT_LIMIT,
  SOCKET_EVENT_WINDOW_MS,
} from "@/config/serverConfig.js";
import { createDropNotice, createEventFloodGuard } from "./eventFloodGuard.js";

const send = (
  guard: ReturnType<typeof createEventFloodGuard>,
  times: number,
) => {
  let passed = 0;
  for (let i = 0; i < times; i++) guard(["typing"], () => (passed += 1));
  return passed;
};

describe("createEventFloodGuard", () => {
  it("drops events over the limit until the window turns", () => {
    let time = 0;
    const guard = createEventFloodGuard(() => time);

    expect(send(guard, SOCKET_EVENT_LIMIT + 20)).toBe(SOCKET_EVENT_LIMIT);
    time += SOCKET_EVENT_WINDOW_MS;
    expect(send(guard, 1)).toBe(1);
  });

  it("answers the ack of a message it drops", () => {
    const guard = createEventFloodGuard(() => 0);
    send(guard, SOCKET_EVENT_LIMIT);
    const answers: unknown[] = [];

    guard(
      ["user-message", { content: "hi" }, (a: unknown) => answers.push(a)],
      () => {
        throw new Error("should not reach the handler");
      },
    );

    expect(answers).toEqual([{ ok: false, code: "TOO_MANY_EVENTS" }]);
  });

  it("tells the sender why a message or a join was dropped", () => {
    const told: unknown[] = [];
    const guard = createEventFloodGuard(
      () => 0,
      createDropNotice((_event, payload) => told.push(payload)),
    );
    send(guard, SOCKET_EVENT_LIMIT + 5);
    expect(told).toEqual([]);

    guard(["user-message", { content: "hi" }], () => {});
    guard(["join-room", { username: "Ada" }], () => {});

    expect(told).toEqual([
      { message: expect.any(String) },
      { message: expect.any(String), code: "JOIN_REFUSED_FOR_NOW" },
    ]);
  });
});
