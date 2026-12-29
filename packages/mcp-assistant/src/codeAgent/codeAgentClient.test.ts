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
    const tools = await new CodeAgentClient(url).getTools();
    const definitions = tools.map(({ definition }) => definition);
    expect(definitions.map(({ name }) => name)).toEqual([
      "git_log",
      "read_file",
    ]);
    const [, readFile] = definitions;
    expect(readFile.input_schema).toMatchObject({
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
    });
    expect(readFile.input_schema).not.toHaveProperty("$schema");
  });

  it("calls tools and passes isError through", async () => {
    const [gitLog, readFile] = await new CodeAgentClient(url).getTools();
    expect(await readFile.run({ path: "README.md" })).toEqual({
      content: "contents of README.md",
      isError: false,
    });
    expect(await gitLog.run({})).toEqual({
      content: "no history",
      isError: true,
    });
  });

  it("offers no tools when the server is down and backs off before retrying", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    let now = 0;
    const client = new CodeAgentClient("http://127.0.0.1:1/mcp", () => now);
    expect(await client.getTools()).toEqual([]);
    now = 1_000;
    expect(await client.getTools()).toEqual([]);
    expect(warn.mock.calls.length).toBe(1);
    warn.mockRestore();
  });
});
