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

// The API rejects a request holding half a surrogate pair, which would fail
// the whole answer rather than one tool call
it("never hands the model half an emoji from a capped result", async () => {
  // Puts the pair astride browse's 12 000 character cap
  const page = `${"a".repeat(11_999)}😀 and more`;
  const fetched = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(page, { headers: { "content-type": "text/plain" } }),
  );

  const outcome = await createToolset({ codebase }).run("browse", {
    url: "http://93.184.215.14/",
  });
  fetched.mockRestore();

  expect(outcome.isError).toBe(false);
  expect(outcome.content).toContain("page truncated");
  expect(JSON.stringify(outcome.content)).not.toContain("\\ud83d");
});
