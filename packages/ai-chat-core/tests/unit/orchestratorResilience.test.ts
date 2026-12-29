/**
 * The orchestrator's bookkeeping under awkward timing: one AI writing in
 * two rooms, listeners that throw, a /clear mid-generation, and the
 * background loop being started and stopped.
 */

import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { BackgroundConversationLoop } from "@/orchestrator/BackgroundConversationLoop.js";
import { ChatOrchestrator } from "@/orchestrator/ChatOrchestrator.js";
import {
  addFakeAI,
  fromPersonUnanswered,
  wait,
} from "../helpers/orchestratorFakes.js";

const MAIN_ROOM = "default";
const PRIVATE_ROOM = "private:ada:TEST_AI";
const AI_ID = "TEST_AI";

describe("ChatOrchestrator resilience", () => {
  let orchestrator: ChatOrchestrator;

  /** One fake AI; `gates` holds one release function per held reply. */
  const setup = () => {
    orchestrator = new ChatOrchestrator();
    orchestrator.stopBackgroundConversation();
    const releases: Array<() => void> = [];
    let heldCalls = 0;
    addFakeAI(orchestrator, AI_ID, {
      reply: async () => {
        if (heldCalls > 0) {
          heldCalls -= 1;
          await new Promise<void>((resolve) => releases.push(resolve));
        }
        return "Hi.";
      },
    });
    return {
      /** Make the next `count` replies wait until released. */
      holdNext: (count = 1) => {
        heldCalls = count;
      },
      releaseAll: () => releases.splice(0).forEach((release) => release()),
    };
  };

  const isGenerating = () =>
    orchestrator.aiServices.get(AI_ID)?.isGenerating ?? false;

  afterEach(() => orchestrator?.cleanup());

  it("keeps an AI marked as generating until its last reply is done", async () => {
    const { holdNext, releaseAll } = setup();
    await orchestrator.handleMessage(fromPersonUnanswered("main"));
    await orchestrator.handleMessage(
      fromPersonUnanswered("private", PRIVATE_ROOM),
    );

    holdNext(1);
    const slow = orchestrator.generateAIResponse(AI_ID, MAIN_ROOM);
    const fast = orchestrator.generateAIResponse(AI_ID, PRIVATE_ROOM);
    await fast;

    // The private reply finished; the main-room one is still being written
    expect(isGenerating()).toBe(true);

    releaseAll();
    await slow;
    expect(isGenerating()).toBe(false);
  });

  it("finishes a reply even when a lifecycle listener throws", async () => {
    setup();
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    const events: string[] = [];
    orchestrator.on("ai-generating-start", () => {
      throw new Error("listener blew up");
    });
    orchestrator.on("ai-generating-stop", () => {
      events.push("stop");
      throw new Error("listener blew up again");
    });
    orchestrator.on("ai-response", () => events.push("response"));
    await orchestrator.handleMessage(fromPersonUnanswered("hello"));

    await orchestrator.generateAIResponse(AI_ID, MAIN_ROOM);

    expect(events).toEqual(["response", "stop"]);
    expect(isGenerating()).toBe(false);
    expect(orchestrator.activeResponseCount).toBe(0);
    logged.mockRestore();
  });

  it("does not spend a room's AI budget on a reply dropped by /clear", async () => {
    const { holdNext, releaseAll } = setup();
    await orchestrator.handleMessage(fromPersonUnanswered("old topic"));

    holdNext(1);
    const generating = orchestrator.generateAIResponse(AI_ID, MAIN_ROOM);
    await wait(5);
    orchestrator.clearRoom(MAIN_ROOM);
    releaseAll();
    await generating;

    expect(orchestrator.getRoomAIStatus(MAIN_ROOM).messageCount).toBe(0);
    expect(orchestrator.contextManager.getContext(50, MAIN_ROOM)).toEqual([]);
  });

  it("stays stopped after stopBackgroundConversation", async () => {
    setup();
    const loop = (
      orchestrator as unknown as { backgroundLoop: BackgroundConversationLoop }
    ).backgroundLoop;

    await orchestrator.handleMessage(fromPersonUnanswered("anyone there?"));

    expect(loop.isRunning).toBe(false);
  });

  it("logs a message it can't handle when nobody listens for errors", async () => {
    setup();
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    orchestrator.contextManager.addMessage = () => {
      throw new Error("context is broken");
    };

    orchestrator.addMessage(fromPersonUnanswered("hello"));
    await wait(30);

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});

describe("BackgroundConversationLoop", () => {
  const makeLoop = () => {
    let ticks = 0;
    const loop = new BackgroundConversationLoop({
      delays: { minBackgroundDelay: 0, maxBackgroundDelay: 0 },
      isAsleep: () => false,
      hasActiveAIs: () => true,
      getLastAIMessageTime: () => Date.now(),
      triggerBackgroundResponses: () => {
        ticks += 1;
      },
      triggerReopening: () => undefined,
    });
    return { loop, getTicks: () => ticks };
  };

  it("stops for good when it was started twice", async () => {
    const { loop, getTicks } = makeLoop();

    loop.start();
    loop.start();
    loop.stop();
    await wait(60);

    expect(getTicks()).toBe(0);
    expect(loop.isRunning).toBe(false);
  });

  it("does not spin when its delays are 0", async () => {
    const { loop, getTicks } = makeLoop();

    loop.start();
    await wait(55);
    loop.stop();

    // A 10 ms floor between ticks: a handful, not hundreds
    expect(getTicks()).toBeGreaterThan(0);
    expect(getTicks()).toBeLessThan(10);
  });
});
