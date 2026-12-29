import { describe, expect, it } from "bun:test";

import {
  applyRoomAIScope,
  canCarryHistory,
  describeScopeProblem,
} from "./roomScope.js";
import { makeFakeOrchestrator } from "./socketTestUtils.js";

describe("applyRoomAIScope", () => {
  it("scopes a private room to its AI and marks it direct-only", () => {
    const { orchestrator, calls } = makeFakeOrchestrator({
      aiIds: ["OPENAI_GPT6_SOL"],
    });

    applyRoomAIScope(orchestrator, "private:ada:OPENAI_GPT6_SOL");

    expect(calls).toEqual([
      {
        method: "setRoomAllowedAIs",
        args: ["private:ada:OPENAI_GPT6_SOL", ["OPENAI_GPT6_SOL"]],
      },
      {
        method: "setRoomDirectOnly",
        args: ["private:ada:OPENAI_GPT6_SOL", true],
      },
    ]);
  });

  it("clears the scope for the main room", () => {
    const { orchestrator, calls } = makeFakeOrchestrator({
      aiIds: ["OPENAI_GPT6_SOL"],
    });

    applyRoomAIScope(orchestrator, "default");

    expect(calls).toEqual([
      { method: "clearRoomAllowedAIs", args: ["default"] },
    ]);
  });

  it("falls back to an unscoped room when the AI is unknown", () => {
    const { orchestrator, calls } = makeFakeOrchestrator({
      aiIds: ["OPENAI_GPT6_SOL"],
    });

    const scope = applyRoomAIScope(orchestrator, "private:ada:RETIRED_MODEL");

    expect(calls).toEqual([
      { method: "clearRoomAllowedAIs", args: ["private:ada:RETIRED_MODEL"] },
    ]);
    expect(scope).toEqual({
      privateAiIds: [],
      unavailableAiIds: ["RETIRED_MODEL"],
    });
  });

  it("scopes a room naming several AIs to all of them as a private group", () => {
    const room = "private:ada:ANTHROPIC_OPUS+OPENAI_GPT6_SOL";
    const { orchestrator, calls } = makeFakeOrchestrator({
      aiIds: ["ANTHROPIC_OPUS", "OPENAI_GPT6_SOL", "XAI_GROK"],
    });

    const scope = applyRoomAIScope(orchestrator, room);

    expect(calls).toEqual([
      {
        method: "setRoomAllowedAIs",
        args: [room, ["ANTHROPIC_OPUS", "OPENAI_GPT6_SOL"]],
      },
      { method: "setRoomPrivateGroup", args: [room, true] },
    ]);
    expect(scope.privateAiIds).toEqual(["ANTHROPIC_OPUS", "OPENAI_GPT6_SOL"]);
    expect(scope.unavailableAiIds).toEqual([]);
  });

  it("leaves unknown AIs out of a group and reports them", () => {
    const room = "private:ada:ANTHROPIC_OPUS+OPENAI_GPT6_SOL+RETIRED_MODEL";
    const { orchestrator, calls } = makeFakeOrchestrator({
      aiIds: ["ANTHROPIC_OPUS", "OPENAI_GPT6_SOL"],
    });

    const scope = applyRoomAIScope(orchestrator, room);

    expect(calls[0]).toEqual({
      method: "setRoomAllowedAIs",
      args: [room, ["ANTHROPIC_OPUS", "OPENAI_GPT6_SOL"]],
    });
    expect(scope.unavailableAiIds).toEqual(["RETIRED_MODEL"]);
  });

  it("runs a group down to one available model as a 1-1 chat", () => {
    const room = "private:ada:OPENAI_GPT6_SOL+RETIRED_MODEL";
    const { orchestrator, calls } = makeFakeOrchestrator({
      aiIds: ["OPENAI_GPT6_SOL"],
    });

    const scope = applyRoomAIScope(orchestrator, room);

    expect(calls).toEqual([
      { method: "setRoomAllowedAIs", args: [room, ["OPENAI_GPT6_SOL"]] },
      { method: "setRoomDirectOnly", args: [room, true] },
    ]);
    expect(scope.privateAiIds).toEqual(["OPENAI_GPT6_SOL"]);
  });
});

describe("describeScopeProblem", () => {
  it.each([
    [[], [], null],
    [["A"], [], null],
    [
      [],
      ["X"],
      "That model isn't available right now, so this room behaves like the main room.",
    ],
    [
      [],
      ["X", "Y"],
      "None of those models are available right now, so this room behaves like the main room.",
    ],
    [["A"], ["X"], "X isn't available right now, so it's not in this chat."],
    [
      ["A"],
      ["X", "Y"],
      "X, Y aren't available right now, so they're not in this chat.",
    ],
  ])(
    "with %j scoped and %j missing says %j",
    (privateAiIds, unavailableAiIds, text) => {
      expect(describeScopeProblem({ privateAiIds, unavailableAiIds })).toBe(
        text,
      );
    },
  );
});

describe("canCarryHistory", () => {
  it("allows moving between the joining user's own private rooms", () => {
    expect(canCarryHistory("private:ada:A", "private:ada:A+B", "ada")).toBe(
      true,
    );
  });

  it("refuses the main room, the same room, and other users' rooms", () => {
    expect(canCarryHistory(undefined, "private:ada:A+B", "ada")).toBe(false);
    expect(canCarryHistory("default", "private:ada:A+B", "ada")).toBe(false);
    expect(canCarryHistory("private:ada:A", "private:ada:A", "ada")).toBe(
      false,
    );
    expect(canCarryHistory("private:bob:A", "private:ada:A+B", "ada")).toBe(
      false,
    );
    expect(canCarryHistory("private:ada:A", "private:bob:A+B", "bob")).toBe(
      false,
    );
  });
});
