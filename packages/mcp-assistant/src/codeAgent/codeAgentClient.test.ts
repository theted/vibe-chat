import { afterAll, describe, expect, it, spyOn } from "bun:test";
import { createServer } from "http";
import type { AddressInfo } from "net";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

import { CodeAgentClient } from "./codeAgentClient.js";

// A stateless Streamable HTTP MCP server shaped like packages/code-agent
const buildServer = () => {
  const server = new McpServer({ name: "fake-code-agent", version: "0.0.0" });
  server.registerTool(
    "read_file",
    { description: "Read a file", inputSchema: { path: z.string() } },
    async ({ path }) => ({
      content: [{ type: "text", text: `contents of ${path}` }],
    }),
  );
  server.registerTool(
    "git_log",
    { description: "Recent commits", inputSchema: {} },
    async () => ({
      content: [{ type: "text", text: "no history" }],
      isError: true,
    }),
  );
  return server;
};

const httpServer = createServer(async (req, res) => {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  res.on("close", () => void server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res);
});
await new Promise<void>((resolve) =>
  httpServer.listen(0, "127.0.0.1", resolve),
);
const { port } = httpServer.address() as AddressInfo;
const url = `http://127.0.0.1:${port}/mcp`;
afterAll(() => httpServer.close());

describe("CodeAgentClient", () => {
  it("lists the server's tools as Anthropic tools, sorted by name", async () => {
    const toolset = await new CodeAgentClient(url).getToolset();
    expect(toolset?.tools.map(({ name }) => name)).toEqual([
      "git_log",
      "read_file",
    ]);
    const readFile = toolset?.tools.find(({ name }) => name === "read_file");
    expect(readFile?.input_schema).toMatchObject({
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    });
    expect(readFile?.input_schema).not.toHaveProperty("$schema");
  });

  it("calls tools and passes isError through", async () => {
    const toolset = await new CodeAgentClient(url).getToolset();
    expect(await toolset!.call("read_file", { path: "README.md" })).toEqual({
      content: "contents of README.md",
      isError: false,
    });
    expect(await toolset!.call("git_log", {})).toEqual({
      content: "no history",
      isError: true,
    });
  });

  it("returns null when the server is down and backs off before retrying", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    let now = 0;
    const client = new CodeAgentClient("http://127.0.0.1:1/mcp", () => now);
    expect(await client.getToolset()).toBeNull();
    now = 1_000;
    expect(await client.getToolset()).toBeNull();
    expect(warn.mock.calls.length).toBe(1);
    warn.mockRestore();
  });
});
