import { describe, expect, it } from "bun:test";
import type { RoomAIStatus } from "@ai-chat/core";
import { SOCKET_EVENTS } from "@ai-chat/ai-configs";

import { PREVIEW_ROOM_ID } from "@/config/serverConfig.js";
import { setupOrchestratorEventBridge } from "./OrchestratorEventBridge.js";
import { makeFakeContext } from "./socketTestUtils.js";

const makeBridge = () => {
  const { context, broadcasts } = makeFakeContext();
  setupOrchestratorEventBridge(context);
  return { orchestrator: context.chatOrchestrator, sent: broadcasts };
};

const status = (overrides: Partial<RoomAIStatus>): RoomAIStatus => ({
  roomId: "default",
  messageCount: 0,
  maxMessages: 10,
  remaining: 10,
  isAsleep: false,
  sleepReason: null,
  lastHumanMessageAt: null,
  lastAIMessageAt: null,
  ...overrides,
});

describe("AI status bridge", () => {
  it("tells the main room and its guests how many AI replies are left", () => {
    const { orchestrator, sent } = makeBridge();

    orchestrator.emit(
      "ai-status-changed",
      status({
        messageCount: 10,
        remaining: 0,
        isAsleep: true,
        sleepReason: "message-limit-reached",
      }),
    );

    expect(sent).toEqual([
      {
        rooms: ["default", PREVIEW_ROOM_ID],
        event: SOCKET_EVENTS.AI_STATUS_CHANGED,
        payload: {
          roomId: "default",
          status: "sleeping",
          reason: "message-limit-reached",
          remaining: 0,
          maxMessages: 10,
          messageCount: 10,
        },
      },
    ]);
  });

  it("keeps a private room's budget to that room", () => {
    const { orchestrator, sent } = makeBridge();

    orchestrator.emit(
      "ai-status-changed",
      status({ roomId: "private:ada:claude", messageCount: 1, remaining: 9 }),
    );

    expect(sent).toHaveLength(1);
    expect(sent[0].rooms).toEqual(["private:ada:claude"]);
    expect(sent[0].payload).toMatchObject({ status: "active", remaining: 9 });
    expect(sent[0].payload).not.toHaveProperty("reason");
  });
});

describe("AI generating bridge", () => {
  it("tells only the AI's own room, and nobody when there is none", () => {
    const { orchestrator, sent } = makeBridge();
    const payload = { roomId: "default", aiId: "claude" };

    orchestrator.emit("ai-generating-start", payload);
    orchestrator.emit("ai-generating-stop", payload);
    orchestrator.emit("ai-generating-start", {});
    orchestrator.emit("ai-generating-stop", undefined);

    expect(sent).toEqual([
      { rooms: ["default"], event: SOCKET_EVENTS.AI_GENERATING_START, payload },
      { rooms: ["default"], event: SOCKET_EVENTS.AI_GENERATING_STOP, payload },
    ]);
  });
});
