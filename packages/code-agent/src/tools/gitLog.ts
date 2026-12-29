/** git_log: recent commits, optionally for one path. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { GIT_LOG_DEFAULT_LIMIT, GIT_LOG_MAX_LIMIT } from "../constants.js";
import { toRepoRelativePath } from "../repoPaths.js";
import type { Workspace } from "../workspace.js";
import { guarded, READ_ONLY } from "./shared.js";

export const gitLog = async (
  workspace: Workspace,
  { path: inputPath, limit }: { path?: string; limit?: number },
): Promise<string> => {
  const relative = toRepoRelativePath(inputPath);
  const count = Math.min(
    Math.max(1, limit ?? GIT_LOG_DEFAULT_LIMIT),
    GIT_LOG_MAX_LIMIT,
  );
  const { stdout } = await workspace.git([
    "log",
    `-n${count}`,
    "--date=short",
    "--pretty=format:%h %ad %an: %s",
    "--",
    relative || ".",
  ]);
  return stdout.trim() || `No commits touch "${relative}".`;
};

export const registerGitLog = (server: McpServer, workspace: Workspace) => {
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
};
