/**
 * End to end through ChatOrchestrator with mock AIs: per-room AI budgets,
 * and @mentions answered by exactly the AI that was mentioned.
 */

import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type FakeTimers from "@sinonjs/fake-timers";
import type { ChatOrchestrator } from "@ai-chat/core";
import {
  createTestOrchestrator,
  findMockAI,
  installFakeClock,
  installMockRegistry,
  NO_BACKGROUND,
  simulateUserMessage,
  tickUntil,
  tickUntilSleep,
  type CollectedEvents,
} from "../helpers/orchestratorTestUtils.js";

const OTHER_ROOM = "room-2";

let clock: FakeTimers.InstalledClock;
let restoreRegistry: () => void;
let orchestrator: ChatOrchestrator;
let events: CollectedEvents;

beforeEach(() => {
  clock = installFakeClock();
  restoreRegistry = installMockRegistry();
});

afterEach(() => {
  orchestrator?.cleanup();
  restoreRegistry();
  clock.uninstall();
});

const aiIdFor = (displayName: string) =>
  findMockAI(orchestrator, displayName).id;

const repliesIn = (roomId: string) =>
  events.aiResponses.filter((response) => response.roomId === roomId);

describe("AI message budget", () => {
  it("is kept per room: a sleeping room doesn't silence another", async () => {
    ({ orchestrator, events } = await createTestOrchestrator({
      aiCount: 3,
      maxAIMessages: 2,
      minBackgroundDelay: 30,
      maxBackgroundDelay: 50,
    }));

    simulateUserMessage(orchestrator, "default", "Talk amongst yourselves");
    await tickUntilSleep(clock, orchestrator, true, "default");

    simulateUserMessage(orchestrator, OTHER_ROOM, "Anyone here?");
    await tickUntil(clock, () => repliesIn(OTHER_ROOM).length > 0, 10_000);

    expect(orchestrator.getRoomAIStatus("default").isAsleep).toBe(true);
    expect(repliesIn("default")).toHaveLength(2);
  });

  it("counts messages from outside responders like @Chat", async () => {
    ({ orchestrator } = await createTestOrchestrator({
      aiCount: 2,
      maxAIMessages: 2,
      ...NO_BACKGROUND,
    }));

    expect(orchestrator.claimAITurn(OTHER_ROOM)).toBe(true);
    expect(orchestrator.claimAITurn(OTHER_ROOM)).toBe(true);
    expect(orchestrator.claimAITurn(OTHER_ROOM)).toBe(false);
    expect(orchestrator.canAIsSpeak(OTHER_ROOM)).toBe(false);

    simulateUserMessage(orchestrator, OTHER_ROOM, "back again");
    await clock.tickAsync(50);
    expect(orchestrator.canAIsSpeak(OTHER_ROOM)).toBe(true);
  });
});

describe("@mentions", () => {
  it("a person's @mention is answered by that AI alone", async () => {
    ({ orchestrator, events } = await createTestOrchestrator({
      aiCount: 5,
      ...NO_BACKGROUND,
    }));

    simulateUserMessage(
      orchestrator,
      "default",
      "@MockAI-3 what do you think?",
    );
    await tickUntil(clock, () => events.aiResponses.length > 0, 10_000);
    await clock.tickAsync(30_000);

    expect(events.aiResponses.map((response) => response.aiId)).toEqual([
      aiIdFor("MockAI-3"),
    ]);
  });

  it("an AI's @mention is answered by the AI it named", async () => {
    // AI-to-AI replies take the background delay band (sped up for mentions),
    // so keep it finite here and finish before the first background tick
    ({ orchestrator, events } = await createTestOrchestrator({
      aiCount: 5,
      minBackgroundDelay: 200_000,
      maxBackgroundDelay: 200_000,
    }));
    const asker = aiIdFor("MockAI-0");

    await orchestrator.handleMessage({
      sender: "MockAI-0",
      displayName: "MockAI-0",
      senderType: "ai",
      aiId: asker,
      roomId: "default",
      content: "@MockAI-2 do you agree?",
    });
    await tickUntil(clock, () => events.aiResponses.length > 0, 150_000);
    await clock.tickAsync(20_000);

    expect(events.aiResponses.map((response) => response.aiId)).toEqual([
      aiIdFor("MockAI-2"),
    ]);
  });

  it("a mentioned AI answers once, even when background ticks pass while it thinks", async () => {
    ({ orchestrator, events } = await createTestOrchestrator({
      aiCount: 2,
      minBackgroundDelay: 5_000,
      maxBackgroundDelay: 5_000,
    }));
    const answers: string[] = [];
    orchestrator.on("message-broadcast", ({ message }) => {
      if (message.replyToMessageId === "question") answers.push(message.aiId);
    });
    const slowModel = findMockAI(orchestrator, "MockAI-0").service!;
    slowModel.generateResponse = async () => {
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      return { content: "Here you go." };
    };
    // Background chatter only runs while the room is lively
    await orchestrator.handleMessage({
      sender: "MockAI-1",
      senderType: "ai",
      aiId: aiIdFor("MockAI-1"),
      roomId: "default",
      content: "Morning all.",
    });

    await orchestrator.handleMessage({
      id: "question",
      sender: "TestUser",
      senderType: "user",
      roomId: "default",
      content: "@MockAI-0 what do you think?",
    });
    await clock.tickAsync(90_000);

    expect(answers).toEqual([aiIdFor("MockAI-0")]);
  });

  it("drops replies still queued for an older message when a person posts again", async () => {
    ({ orchestrator, events } = await createTestOrchestrator({
      aiCount: 5,
      ...NO_BACKGROUND,
    }));

    simulateUserMessage(orchestrator, "default", "first thought");
    // Under the 10ms minimum reply delay these tests use: nothing is due yet
    await clock.tickAsync(5);
    simulateUserMessage(
      orchestrator,
      "default",
      "@MockAI-4 actually, you answer",
    );
    await tickUntil(clock, () => events.aiResponses.length > 0, 10_000);
    await clock.tickAsync(30_000);

    expect(events.aiResponses.map((response) => response.aiId)).toEqual([
      aiIdFor("MockAI-4"),
    ]);
  });
});
