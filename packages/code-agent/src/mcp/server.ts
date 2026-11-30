/**
 * The code agent's MCP server. @Chat connects over Streamable HTTP; Claude
 * Code or the MCP inspector can connect the same way. Phase 1 exposes
 * read-only tools; change jobs (draft PRs) come next (docs/plans/code-agent.md).
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import {
  GIT_LOG_MAX_LIMIT,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
} from "../constants.js";
import { GitHubError, type GitHubClient } from "../github.js";
import { RepoPathError } from "../repoPaths.js";
import {
  gitLog,
  grepCode,
  listFiles,
  readFile,
  ReadToolError,
} from "../tools/readTools.js";
import type { Workspace } from "../workspace.js";

const SERVER_INSTRUCTIONS =
  "Read access to the Vibe Chat repository (default branch, refreshed about once a minute). " +
  "Use list_files and grep_code to find things, read_file to read them with line numbers, git_log for recent history, and get_pull_request for a PR's files and CI status. " +
  "Paths are relative to the repo root, e.g. packages/server/src/app.ts.";

export type CodeAgentDependencies = {
  workspace: Workspace;
  github: GitHubClient;
};

const textResult = (text: string, isError = false): CallToolResult => ({
  content: [{ type: "text", text }],
  isError,
});

const EXPECTED_ERRORS = [RepoPathError, ReadToolError, GitHubError];

/**
 * Expected failures (bad path, no such PR) go back as isError results the
 * model can recover from; anything else is logged with the tool name.
 */
const guarded =
  <Args>(
    toolName: string,
    handler: (args: Args) => Promise<string>,
    workspace?: Workspace,
  ) =>
  async (args: Args): Promise<CallToolResult> => {
    try {
      await workspace?.ensureFresh();
      return textResult(await handler(args));
    } catch (error) {
      if (EXPECTED_ERRORS.some((type) => error instanceof type)) {
        return textResult((error as Error).message, true);
      }
      console.error(`[CodeAgent] ${toolName} failed:`, error);
      return textResult(
        `${toolName} failed unexpectedly: ${(error as Error).message}`,
        true,
      );
    }
  };

const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

const pathField = (example: string) =>
  z.string().describe(`Path relative to the repo root, e.g. '${example}'.`);

export const createCodeAgentMcpServer = ({
  workspace,
  github,
}: CodeAgentDependencies): McpServer => {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  server.registerTool(
    "read_file",
    {
      title: "Read a file",
      description:
        "Read one file from Vibe Chat's repository, with line numbers. Long files come back in pieces: ask for a line range, or continue from where the result says it stopped. " +
        "Call it after search_codebase, grep_code or list_files has told you which file matters, and before stating how that code works.",
      inputSchema: {
        path: pathField("packages/server/src/app.ts"),
        start_line: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("First line to return (default 1)."),
        end_line: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            "Last line to return (default: end of file, up to the size cap).",
          ),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "read_file",
      ({ path, start_line, end_line }) =>
        readFile(workspace, { path, startLine: start_line, endLine: end_line }),
      workspace,
    ),
  );

  server.registerTool(
    "list_files",
    {
      title: "List files",
      description:
        "List the repository's tracked files. With only `dir`: that directory's entries (subdirectories end in /). " +
        "With `glob`: every file under `dir` matching it, e.g. '**/*.test.ts'. Use it to find where things live when you know the area but not the file.",
      inputSchema: {
        dir: z
          .string()
          .optional()
          .describe(
            "Directory relative to the repo root, e.g. 'packages/client/src'. Empty for the root.",
          ),
        glob: z
          .string()
          .optional()
          .describe(
            "Optional glob under dir, e.g. '**/*.tsx'. Use ** to match nested folders.",
          ),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "list_files",
      ({ dir, glob }) => listFiles(workspace, { dir, glob }),
      workspace,
    ),
  );

  server.registerTool(
    "grep_code",
    {
      title: "Search file contents",
      description:
        "Regex search (ripgrep) over the repository's files; returns `path:line:text` matches. " +
        "Best for exact identifiers, strings and config keys, e.g. 'CHAT_ASSISTANT_AI_COOLDOWN_MS' or 'socket\\.on\\(\"join'. For concepts, search_codebase is better.",
      inputSchema: {
        pattern: z
          .string()
          .min(1)
          .describe(
            "Rust regex syntax. Escape regex characters for a literal match.",
          ),
        path: z
          .string()
          .optional()
          .describe(
            "Optional file or directory to limit the search, e.g. 'packages/server'.",
          ),
        ignore_case: z
          .boolean()
          .optional()
          .describe("Case-insensitive match (default false)."),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "grep_code",
      ({ pattern, path, ignore_case }) =>
        grepCode(workspace, { pattern, path, ignoreCase: ignore_case }),
      workspace,
    ),
  );

  server.registerTool(
    "git_log",
    {
      title: "Recent commits",
      description:
        "Recent commits on the default branch (short sha, date, author, subject), optionally only those touching a path. " +
        "Use it for 'what changed recently' or 'when did X change' questions.",
      inputSchema: {
        path: z
          .string()
          .optional()
          .describe(
            "Optional file or directory, e.g. 'packages/ai-configs/src/participants.ts'.",
          ),
        limit: z
          .number()
          .int()
          .min(1)
          .max(GIT_LOG_MAX_LIMIT)
          .optional()
          .describe("How many commits (default 15)."),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "git_log",
      ({ path, limit }) => gitLog(workspace, { path, limit }),
      workspace,
    ),
  );

  server.registerTool(
    "get_pull_request",
    {
      title: "Pull request status",
      description:
        "One pull request in Vibe Chat's GitHub repository: title, state (open, draft, merged), branch, changed files, CI check results and the start of its description. " +
        "Use it when someone asks about a PR by number, e.g. whether #331 passed CI or what it changes.",
      inputSchema: {
        number: z
          .number()
          .int()
          .min(1)
          .describe("The pull request number, e.g. 321."),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    guarded("get_pull_request", ({ number }) =>
      github.describePullRequest(number),
    ),
  );

  return server;
};
