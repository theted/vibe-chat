/**
 * The orchestrator's bookkeeping under awkward timing: one AI writing in
 * two rooms, listeners that throw, a /clear mid-generation, and the
 * background loop being started and stopped.
 */

import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { BackgroundConversationLoop } from "@/orchestrator/BackgroundConversationLoop.js";
import { ChatOrchestrator } from "@/orchestrator/ChatOrchestrator.js";
import type { IAIService } from "@/types/index.js";
import type { ContextMessage } from "@/types/orchestrator.js";

const MAIN_ROOM = "default";
const PRIVATE_ROOM = "private:ada:TEST_AI";
const AI_ID = "TEST_AI";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const userMessage = (content: string, roomId = MAIN_ROOM): ContextMessage => ({
  sender: "Ada",
  senderType: "user",
  content,
  roomId,
  // Keeps handleMessage from scheduling replies; tests generate them directly
  suppressAIResponses: true,
});

describe("ChatOrchestrator resilience", () => {
  let orchestrator: ChatOrchestrator;

  /** One fake AI; `gates` holds one release function per held reply. */
  const setup = () => {
    orchestrator = new ChatOrchestrator();
    orchestrator.stopBackgroundConversation();
    const releases: Array<() => void> = [];
    let heldCalls = 0;
    const service = {
      generateResponse: async () => {
        if (heldCalls > 0) {
          heldCalls -= 1;
          await new Promise<void>((resolve) => releases.push(resolve));
        }
        return "Hi.";
      },
      getModel: () => "test-model-1",
    } as unknown as IAIService;
    orchestrator.aiServices.set(AI_ID, {
      id: AI_ID,
      name: "Test AI",
      displayName: "Test AI",
      alias: "test-ai",
      normalizedAlias: "testai",
      isActive: true,
      service,
    });
    orchestrator.activeAIs.push(AI_ID);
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
    await orchestrator.handleMessage(userMessage("main"));
    await orchestrator.handleMessage(userMessage("private", PRIVATE_ROOM));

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
    await orchestrator.handleMessage(userMessage("hello"));

    await orchestrator.generateAIResponse(AI_ID, MAIN_ROOM);

    expect(events).toEqual(["response", "stop"]);
    expect(isGenerating()).toBe(false);
    expect(orchestrator.activeResponseCount).toBe(0);
    logged.mockRestore();
  });

  it("does not spend a room's AI budget on a reply dropped by /clear", async () => {
    const { holdNext, releaseAll } = setup();
    await orchestrator.handleMessage(userMessage("old topic"));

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

    await orchestrator.handleMessage(userMessage("anyone there?"));
    orchestrator.wakeUpAIs(MAIN_ROOM);

    expect(loop.isRunning).toBe(false);
  });

  it("logs a message it can't handle when nobody listens for errors", async () => {
    setup();
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    orchestrator.contextManager.addMessage = () => {
      throw new Error("context is broken");
    };

    orchestrator.addMessage(userMessage("hello"));
    await wait(30);

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});

describe("BackgroundConversationLoop", () => {
  const makeLoop = () => {
    let ticks = 0;
    const loop = new BackgroundConversationLoop({
      isAsleep: () => false,
      hasActiveAIs: () => true,
      getLastAIMessageTime: () => Date.now(),
      triggerBackgroundResponses: () => {
        ticks += 1;
      },
      triggerReopening: () => undefined,
      getDelays: () => ({ minBackgroundDelay: 0, maxBackgroundDelay: 0 }),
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
