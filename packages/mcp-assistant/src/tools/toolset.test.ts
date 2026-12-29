import { describe, expect, it, spyOn } from "bun:test";

import { EmbeddingProviderError } from "../embeddingErrors.js";
import type { AgentTool } from "./agentTool.js";
import { createToolset } from "./toolset.js";

const codebase = { search: async () => [] };

describe("search_codebase", () => {
  it("tells the model code search is down when the embedder is out of budget", async () => {
    const toolset = createToolset({
      codebase: {
        search: async () => {
          throw new EmbeddingProviderError("mistral", 402, new Error("402"));
        },
      },
    });
    const logged = spyOn(console, "error").mockImplementation(() => {});

    const outcome = await toolset.run("search_codebase", {
      query: "chat history context limit",
    });
    const logCount = logged.mock.calls.length;
    logged.mockRestore();

    expect(outcome.isError).toBe(true);
    expect(outcome.content).toStartWith("Code search is unavailable:");
    expect(outcome.content).toContain("billing");
    expect(outcome.content).toContain("Don't retry search_codebase");
    expect(logCount).toBe(1);
  });
});

describe("code agent tools", () => {
  it("are offered after the built-in tools and get the model's input", async () => {
    const inputs: unknown[] = [];
    const readFile: AgentTool = {
      definition: { name: "read_file", input_schema: { type: "object" } },
      run: async (input) => {
        inputs.push(input);
        return { content: "file text", isError: false };
      },
    };
    const toolset = createToolset({ codebase, codeTools: [readFile] });

    expect(
      toolset.definitions.map((tool) => "name" in tool && tool.name),
    ).toEqual(["search_codebase", "browse", "web_search", "read_file"]);
    expect(await toolset.run("read_file", { path: "a.ts" })).toEqual({
      content: "file text",
      isError: false,
    });
    expect(inputs).toEqual([{ path: "a.ts" }]);
  });

  it("are unknown when no code agent is connected", async () => {
    const outcome = await createToolset({ codebase }).run("read_file", {
      path: "a.ts",
    });
    expect(outcome.isError).toBe(true);
    expect(outcome.content).toBe('Unknown tool "read_file".');
  });
});

it("turns an unexpected crash into a result the model can recover from", async () => {
  const toolset = createToolset({
    codebase: {
      search: async () => {
        throw new Error("boom");
      },
    },
  });
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const outcome = await toolset.run("search_codebase", { query: "x" });
  logged.mockRestore();

  expect(outcome).toEqual({
    content:
      "The search_codebase tool failed unexpectedly (boom). Try a different approach or answer with what you have.",
    isError: true,
  });
});
