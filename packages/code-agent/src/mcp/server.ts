/**
 * The code agent's MCP server. @Chat connects over Streamable HTTP; Claude
 * Code or the MCP inspector can connect the same way. Phase 1 exposes
 * read-only tools; change jobs (draft PRs) come next (docs/plans/code-agent.md).
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "../constants.js";
import type { GitHubClient } from "../github.js";
import { registerGitLog } from "../tools/gitLog.js";
import { registerGrepCode } from "../tools/grepCode.js";
import { registerListFiles } from "../tools/listFiles.js";
import { registerGetPullRequest } from "../tools/pullRequest.js";
import { registerReadFile } from "../tools/readFile.js";
import type { Workspace } from "../workspace.js";

const SERVER_INSTRUCTIONS =
  "Read access to the Vibe Chat repository (default branch, refreshed about once a minute). " +
  "Use list_files and grep_code to find things, read_file to read them with line numbers, git_log for recent history, and get_pull_request for a PR's files and CI status. " +
  "Paths are relative to the repo root, e.g. packages/server/src/app.ts.";

export type CodeAgentDependencies = {
  workspace: Workspace;
  github: GitHubClient;
};

export const createCodeAgentMcpServer = ({
  workspace,
  github,
}: CodeAgentDependencies): McpServer => {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  registerReadFile(server, workspace);
  registerListFiles(server, workspace);
  registerGrepCode(server, workspace);
  registerGitLog(server, workspace);
  registerGetPullRequest(server, github);

  return server;
};
