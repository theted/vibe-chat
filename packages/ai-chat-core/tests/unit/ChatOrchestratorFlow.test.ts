/**
 * A message's way through the orchestrator, seen from outside: what is
 * broadcast, what gets queued, and what the status report says. Pins the
 * wiring between the broker, scheduler and queue.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type FakeTimers from "@sinonjs/fake-timers";
import { ChatOrchestrator } from "@/orchestrator/ChatOrchestrator.js";
import type { ContextMessage } from "@/types/orchestrator.js";
import {
  addFakeAI,
  fromPerson,
  fromPersonUnanswered,
} from "../helpers/orchestratorFakes.js";
import { installFakeClock } from "../helpers/orchestratorTestUtils.js";

const ROOM = "default";
const OTHER_ROOM = "room-2";
// The broker hands queued messages on after a short processing delay
const BROKER_SETTLE_MS = 50;
// Past the first-responder delay, the model call and the typing hold
const REPLY_SETTLE_MS = 20_000;

const fromAI = (
  aiId: string,
  content: string,
  roomId = ROOM,
): ContextMessage => ({
  sender: aiId,
  displayName: aiId,
  senderType: "ai",
  aiId,
  content,
  roomId,
});

describe("ChatOrchestrator message flow", () => {
  let clock: FakeTimers.InstalledClock;
  let orchestrator: ChatOrchestrator;
  const queued = () => orchestrator.getStatus().pendingResponses;

  beforeEach(() => {
    clock = installFakeClock();
    orchestrator = new ChatOrchestrator();
    orchestrator.stopBackgroundConversation();
    addFakeAI(orchestrator, "ALPHA");
    addFakeAI(orchestrator, "BETA");
  });

  afterEach(() => {
    orchestrator.cleanup();
    clock.uninstall();
  });

  it("broadcasts each handled message with its room, after scheduling its replies", async () => {
    const broadcasts: Array<{ payload: unknown; queuedThen: number }> = [];
    orchestrator.on("message-broadcast", (payload) =>
      broadcasts.push({ payload, queuedThen: queued() }),
    );
    const question = fromPerson("@alpha are you there?", { roomId: ROOM });
    const aside = fromAI("BETA", "Just thinking aloud.", OTHER_ROOM);

    await orchestrator.handleMessage(question);
    await orchestrator.handleMessage(aside);

    expect(broadcasts.map(({ payload }) => payload)).toEqual([
      { message: question, roomId: ROOM },
      { message: aside, roomId: OTHER_ROOM },
    ]);
    // The very object that came in, not the stored copy
    expect((broadcasts[0].payload as { message: unknown }).message).toBe(
      question,
    );
    expect(broadcasts[0].queuedThen).toBe(1);
  });

  it("delivers a message added through the broker, stamped with an id", async () => {
    const broadcasts: ContextMessage[] = [];
    orchestrator.on("message-broadcast", ({ message }) =>
      broadcasts.push(message),
    );

    orchestrator.addMessage(fromPersonUnanswered("hello"));
    await clock.tickAsync(BROKER_SETTLE_MS);

    expect(broadcasts).toHaveLength(1);
    expect(broadcasts[0]).toMatchObject({ content: "hello", sender: "Ada" });
    expect(typeof broadcasts[0].id).toBe("string");
  });

  it("starts no AI-driven round in a room on hold, and does again once released", async () => {
    orchestrator.setRoomOnHold(ROOM, true);
    await orchestrator.handleMessage(fromAI("BETA", "@alpha thoughts?"));
    expect(queued()).toBe(0);

    orchestrator.setRoomOnHold(ROOM, false);
    await orchestrator.handleMessage(fromAI("BETA", "@alpha still there?"));
    expect(queued()).toBe(1);
  });

  it("holds one room without holding the others", async () => {
    orchestrator.setRoomOnHold(OTHER_ROOM, true);

    await orchestrator.handleMessage(fromAI("BETA", "@alpha thoughts?"));

    expect(queued()).toBe(1);
  });

  it("only lets a room's allowed AIs answer in it", async () => {
    const started: string[] = [];
    orchestrator.on("ai-generating-start", ({ aiId, roomId }) =>
      started.push(`${roomId}:${aiId}`),
    );
    orchestrator.setRoomAllowedAIs(OTHER_ROOM, ["BETA"]);

    // ALPHA isn't in OTHER_ROOM, so the mention there names nobody and the
    // room's only AI picks the message up; in the main room ALPHA answers
    await orchestrator.handleMessage(
      fromPerson("@alpha are you in here?", { roomId: OTHER_ROOM }),
    );
    await orchestrator.handleMessage(fromPerson("@alpha and here?"));
    await clock.tickAsync(REPLY_SETTLE_MS);

    expect(started.sort()).toEqual([`${ROOM}:ALPHA`, `${OTHER_ROOM}:BETA`]);
  });

  it("lets every AI back into a room whose allowlist is cleared", async () => {
    const started: string[] = [];
    orchestrator.on("ai-generating-start", ({ aiId }) => started.push(aiId));
    orchestrator.setRoomAllowedAIs(OTHER_ROOM, ["BETA"]);
    orchestrator.clearRoomAllowedAIs(OTHER_ROOM);

    await orchestrator.handleMessage(
      fromPerson("@alpha are you in here?", { roomId: OTHER_ROOM }),
    );
    await clock.tickAsync(REPLY_SETTLE_MS);

    expect(started).toEqual(["ALPHA"]);
  });

  it("drops the replies queued for an AI that is removed", async () => {
    await orchestrator.handleMessage(fromPerson("@alpha are you there?"));
    expect(queued()).toBe(1);

    expect(orchestrator.removeAI("ALPHA")).toBe(true);

    expect(queued()).toBe(0);
    expect(orchestrator.activeAIs).toEqual(["BETA"]);
  });

  it("tracks the last AI message of the main room only", async () => {
    expect(orchestrator.lastAIMessageTime).toBe(0);

    await orchestrator.handleMessage(fromAI("BETA", "elsewhere", OTHER_ROOM));
    expect(orchestrator.lastAIMessageTime).toBe(0);

    const before = Date.now();
    await orchestrator.handleMessage(fromAI("BETA", "in the main room"));
    expect(orchestrator.lastAIMessageTime).toBeGreaterThanOrEqual(before);
  });

  it("reports its status in the shape /api/stats serves", async () => {
    await orchestrator.handleMessage(fromPerson("@alpha are you there?"));

    expect(orchestrator.getStatus()).toEqual({
      aiServices: 2,
      activeAIs: 2,
      maxAIMessages: 10,
      rooms: [
        {
          roomId: ROOM,
          messageCount: 0,
          maxMessages: 10,
          remaining: 10,
          isAsleep: false,
          sleepReason: null,
          lastHumanMessageAt: expect.any(Number),
          lastAIMessageAt: null,
        },
      ],
      pendingResponses: 1,
      activeResponses: 0,
      contextSize: 1,
      queueStatus: { queueLength: 0, isProcessing: false, maxQueueSize: 1000 },
    });
  });

  it("forgets everything queued on cleanup", async () => {
    await orchestrator.handleMessage(fromPerson("@alpha are you there?"));
    orchestrator.setRoomOnHold(ROOM, true);

    orchestrator.cleanup();

    expect(orchestrator.getStatus()).toMatchObject({
      aiServices: 0,
      activeAIs: 0,
      rooms: [],
      pendingResponses: 0,
      contextSize: 0,
    });
  });
});
