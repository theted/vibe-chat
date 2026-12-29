/** What every MCP tool here shares: its annotations and how it reports back. */
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import { GitHubError } from "../github.js";
import { RepoPathError } from "../repoPaths.js";
import type { Workspace } from "../workspace.js";

export const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

export class ReadToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReadToolError";
  }
}

const textResult = (text: string, isError = false): CallToolResult => ({
  content: [{ type: "text", text }],
  isError,
});

const EXPECTED_ERRORS = [RepoPathError, ReadToolError, GitHubError];

/**
 * Wraps a tool handler. Expected failures (bad path, no such PR) go back as
 * isError results the model can recover from; anything else is logged with the
 * tool name. Pass `workspace` for tools that read the checkout, to refresh it first.
 */
export const guarded =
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
