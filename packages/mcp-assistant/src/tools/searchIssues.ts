import {
  type AgentTool,
  defineTool,
  fail,
  readString,
  succeed,
} from "./agentTool.js";
import type { IssueToolContext } from "./issueToolContext.js";

const definition = defineTool({
  name: "search_github_issues",
  description:
    "Search the issues (open and closed) in Vibe Chat's own GitHub repository. " +
    "Call this before create_github_issue to check whether the request is already tracked, and when someone asks whether a feature or bug has an issue. " +
    "Returns up to 5 matches with number, state, title and URL.",
  properties: {
    query: {
      type: "string",
      description:
        "A few key words from the request, e.g. 'dark mode toggle' or 'mention autocomplete'.",
    },
  },
});

export const searchIssuesTool = ({
  client,
}: Pick<IssueToolContext, "client">): AgentTool => ({
  definition,
  run: async (input) => {
    const query = readString(input, "query");
    if (!query) return fail("search_github_issues needs a non-empty `query`.");

    const issues = await client.search(query);
    if (issues.length === 0) {
      return succeed(`No issues in ${client.repo} match "${query}".`);
    }
    return succeed(
      issues
        .map(
          ({ number, state, title, url }) =>
            `#${number} [${state}] ${title} - ${url}`,
        )
        .join("\n"),
    );
  },
});
