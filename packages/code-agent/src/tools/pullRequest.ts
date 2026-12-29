/** get_pull_request: the one tool that asks GitHub instead of the checkout. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { GitHubClient } from "../github.js";
import { guarded } from "./shared.js";

export const registerGetPullRequest = (
  server: McpServer,
  github: GitHubClient,
) => {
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
};
