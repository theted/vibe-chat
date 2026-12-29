/** Every tool one @Chat run may use: what the model is offered and how its calls run. */
import type Anthropic from "@anthropic-ai/sdk";

import { type CodebaseSearch, MissingIndexError } from "../codeSearch.js";
import { GitHubIssuesError } from "../github/githubIssues.js";
import { sanitizeText } from "../sanitizeText.js";
import { addIssueCommentTool } from "./addIssueComment.js";
import { type AgentTool, fail, type ToolResult } from "./agentTool.js";
import { BrowseError, browseTool } from "./browse.js";
import { createIssueTool } from "./createIssue.js";
import type { IssueToolContext } from "./issueToolContext.js";
import { searchCodebaseTool } from "./searchCodebase.js";
import { searchIssuesTool } from "./searchIssues.js";
import { UnsafeUrlError } from "./urlSafety.js";

export type ToolSources = {
  codebase: Pick<CodebaseSearch, "search">;
  /** Present only when the server can file issues in its repo */
  issues?: IssueToolContext;
  /** The code-agent MCP server's tools; empty when it's unset or unreachable */
  codeTools?: AgentTool[];
};

export type Toolset = {
  definitions: Anthropic.Beta.BetaToolUnion[];
  run: (name: string, input: unknown) => Promise<ToolResult>;
};

// Each web search pulls ~20k tokens of results into context; cap per question
const WEB_SEARCH_MAX_USES = 2;

// Server tool: Anthropic runs the search, results come back inline - no
// tool_use block for us to execute. Pairs with our client-side browse tool.
const WEB_SEARCH_TOOL: Anthropic.Beta.BetaWebSearchTool20260209 = {
  type: "web_search_20260209",
  name: "web_search",
  max_uses: WEB_SEARCH_MAX_USES,
};

// Their messages are written for the model: what went wrong, what to try
const EXPECTED_ERRORS = [
  BrowseError,
  UnsafeUrlError,
  MissingIndexError,
  GitHubIssuesError,
];

const definitionOf = ({ definition }: AgentTool) => definition;

export const createToolset = ({
  codebase,
  issues,
  codeTools = [],
}: ToolSources): Toolset => {
  const coreTools = [searchCodebaseTool(codebase), browseTool];
  const optionalTools = [
    ...(issues
      ? [
          searchIssuesTool(issues),
          createIssueTool(issues),
          addIssueCommentTool(issues),
        ]
      : []),
    ...codeTools,
  ];
  const clientTools = [...coreTools, ...optionalTools];

  const runTool: Toolset["run"] = async (name, input) => {
    const tool = clientTools.find(({ definition }) => definition.name === name);
    if (!tool) return fail(`Unknown tool "${name}".`);
    try {
      return await tool.run(input);
    } catch (error) {
      const { message } = error as Error;
      if (EXPECTED_ERRORS.some((expected) => error instanceof expected)) {
        return fail(message);
      }
      console.error(`[ChatAgent] Tool "${name}" failed unexpectedly:`, error);
      return fail(
        `The ${name} tool failed unexpectedly (${message}). Try a different approach or answer with what you have.`,
      );
    }
  };

  return {
    // Fixed order: tools render first in the prompt, so a stable list keeps
    // the prompt-cache prefix stable
    definitions: [
      ...coreTools.map(definitionOf),
      WEB_SEARCH_TOOL,
      ...optionalTools.map(definitionOf),
    ],
    /**
     * Runs one client-side tool call. Failures come back as `isError: true`
     * results the model can read and recover from (try another URL, rephrase
     * the query) rather than exceptions that abort the whole turn.
     */
    run: async (name, input) => {
      const result = await runTool(name, input);
      // Any tool may cut its text mid-emoji to stay within its size cap
      return { ...result, content: sanitizeText(result.content) };
    },
  };
};
