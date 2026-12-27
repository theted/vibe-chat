/**
 * HTTP entry point: MCP over Streamable HTTP at /mcp, plus /health.
 * Stateless: every POST gets a fresh server and transport, so there are no
 * sessions to keep and a restart never strands a client.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "http";
import path from "path";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import {
  DEFAULT_BRANCH,
  DEFAULT_PORT,
  DEFAULT_REPO,
  DEFAULT_WORKSPACE_DIR,
  HEALTH_PATH,
  MCP_PATH,
} from "./constants.js";
import { GitHubClient } from "./github.js";
import { createCodeAgentMcpServer } from "./mcp/server.js";
import { Workspace } from "./workspace.js";

const readConfig = () => {
  const repo = process.env.GITHUB_AGENT_REPO || DEFAULT_REPO;
  const token = process.env.GITHUB_AGENT_TOKEN || undefined;
  // An existing checkout (local dev) is read as is; otherwise clone into the volume
  const localRepoDir = process.env.CODE_AGENT_REPO_DIR;
  const workspace = localRepoDir
    ? new Workspace({ dir: localRepoDir })
    : new Workspace({
        dir: path.join(
          process.env.CODE_AGENT_WORKSPACE_DIR || DEFAULT_WORKSPACE_DIR,
          "repo",
        ),
        cloneUrl: `https://github.com/${repo}.git`,
        branch: process.env.CODE_AGENT_BRANCH || DEFAULT_BRANCH,
      });
  return {
    port: Number(process.env.CODE_AGENT_PORT) || DEFAULT_PORT,
    workspace,
    github: new GitHubClient(repo, token),
  };
};

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
  res
    .writeHead(status, { "Content-Type": "application/json" })
    .end(JSON.stringify(body));
};

const handleMcp = async (
  req: IncomingMessage,
  res: ServerResponse,
  deps: ReturnType<typeof readConfig>,
) => {
  if (req.method !== "POST") {
    // Stateless server: no SSE stream to resume, no session to delete
    sendJson(res, 405, {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    });
    return;
  }
  const server = createCodeAgentMcpServer(deps);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
};

const main = async () => {
  const deps = readConfig();
  // Clone before taking traffic, so the first question doesn't wait on it
  await deps.workspace.ensureFresh();
  console.info(
    `[CodeAgent] Repo ${deps.github.repo} at ${await deps.workspace.headCommit()} in ${deps.workspace.dir}`,
  );

  createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === HEALTH_PATH)
      return sendJson(res, 200, { status: "ok" });
    if (url.pathname !== MCP_PATH)
      return sendJson(res, 404, { error: "Not found" });
    handleMcp(req, res, deps).catch((error) => {
      console.error("[CodeAgent] MCP request failed:", error);
      if (!res.headersSent) {
        sendJson(res, 500, {
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal error" },
          id: null,
        });
      }
    });
  }).listen(deps.port, () => {
    console.info(`[CodeAgent] MCP server on :${deps.port}${MCP_PATH}`);
  });
};

main().catch((error) => {
  console.error("[CodeAgent] Failed to start:", error);
  process.exit(1);
});
