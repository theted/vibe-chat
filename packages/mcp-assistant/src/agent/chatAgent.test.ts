import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type Anthropic from "@anthropic-ai/sdk";

import type { AgentTool } from "../tools/agentTool";
import type { ToolSources } from "../tools/toolset";
import { runChatAgent } from "./chatAgent";

type Reply = { stop_reason: string; content: unknown[] };
type SentRequest = {
  tool_choice: { type: string };
  messages: { role: string; content: unknown }[];
};

const text = (value: string, stop_reason = "end_turn"): Reply => ({
  stop_reason,
  content: [{ type: "text", text: value }],
});

const toolUse = (...queries: string[]): Reply => ({
  stop_reason: "tool_use",
  content: queries.map((query, index) => ({
    type: "tool_use",
    id: `call-${index}`,
    name: "search_codebase",
    input: { query },
  })),
});

/** Runs the agent against scripted replies; the last one repeats forever. */
const runAgainst = async (
  replies: Reply[],
  sources: Partial<ToolSources> = {},
) => {
  const requests: SentRequest[] = [];
  const create = async (request: SentRequest) => {
    // Copied: the loop keeps appending to the same messages array
    requests.push({ ...request, messages: [...request.messages] });
    const reply = replies[Math.min(requests.length, replies.length) - 1];
    return { model: "m", usage: {}, ...reply };
  };
  const codebase = {
    search: async (query: string) => [
      {
        relativePath: `${query}.ts`,
        startLine: 1,
        endLine: 2,
        content: query,
        distance: 0,
      },
    ],
  };
  const result = await runChatAgent(
    { question: "how?", history: [] },
    {
      client: { beta: { messages: { create } } } as unknown as Anthropic,
      model: "m",
      tools: { codebase, ...sources },
    },
  );
  return { result, requests };
};

describe("runChatAgent", () => {
  const info = spyOn(console, "info");
  beforeAll(() => void info.mockImplementation(() => {}));
  afterAll(() => info.mockRestore());

  test("forbids tools after 5 rounds, so a run always ends", async () => {
    const { result, requests } = await runAgainst([toolUse("again")]);
    expect(requests.map(({ tool_choice }) => tool_choice.type)).toEqual([
      ...Array(5).fill("auto"),
      "none",
    ]);
    expect(result.answer).toBe("");
  });

  test("gets 8 rounds when it can read code", async () => {
    const readFile: AgentTool = {
      definition: { name: "read_file", input_schema: { type: "object" } },
      run: async () => ({ content: "", isError: false }),
    };
    const { requests } = await runAgainst([toolUse("again")], {
      codeTools: [readFile],
    });
    expect(requests).toHaveLength(9);
    expect(requests.at(-1)?.tool_choice.type).toBe("none");
  });

  test("returns parallel results in one message and collects the snippets", async () => {
    const { result, requests } = await runAgainst([
      toolUse("a", "", "b"),
      text(" done "),
    ]);
    const { role, content } = requests[1].messages.at(-1) ?? {};
    expect(role).toBe("user");
    expect(content).toMatchObject([
      { tool_use_id: "call-0", is_error: false },
      { tool_use_id: "call-1", is_error: true },
      { tool_use_id: "call-2", is_error: false },
    ]);
    expect(result.answer).toBe("done");
    expect(result.toolCalls).toHaveLength(3);
    expect(result.snippets.map(({ relativePath }) => relativePath)).toEqual([
      "a.ts",
      "b.ts",
    ]);
  });

  test("resumes a paused turn by resending it", async () => {
    const { result, requests } = await runAgainst([
      text("searching", "pause_turn"),
      text("found it"),
    ]);
    expect(requests[1].messages.map(({ role }) => role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(result.answer).toBe("found it");
  });

  test("answers a safety refusal with a fixed line", async () => {
    const { result } = await runAgainst([text("", "refusal")]);
    expect(result.answer).toStartWith("I can't help with that one");
  });
});
