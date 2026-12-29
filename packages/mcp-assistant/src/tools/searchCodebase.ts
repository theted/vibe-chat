import { type CodebaseSearch, formatSearchResult } from "../codeSearch.js";
import { SEARCH_DEFAULT_RESULTS } from "../constants.js";
import { EmbeddingProviderError } from "../embeddingErrors.js";
import {
  type AgentTool,
  defineTool,
  fail,
  readString,
  succeed,
} from "./agentTool.js";

const definition = defineTool({
  name: "search_codebase",
  description:
    "Semantic search over Vibe Chat's own source code, configuration and docs (TypeScript, React, Docker/compose files, READMEs). " +
    "Call this for ANY question about how this chat application works, is built, configured or deployed - e.g. how AIs pick who responds, which models are available, how @mentions are routed. " +
    "Returns the closest matching chunks, each labelled with its file path and line range. " +
    "Phrase queries the way the code would describe the concept (e.g. 'response scheduler mention priority'), and search again with different wording if the first results miss. " +
    "Not for general programming knowledge or anything outside this repository.",
  properties: {
    query: {
      type: "string",
      description:
        "What to look for, in natural language or identifiers, e.g. 'how is the rate limit for user messages configured'.",
    },
  },
});

export const searchCodebaseTool = (
  codebase: Pick<CodebaseSearch, "search">,
): AgentTool => ({
  definition,
  run: async (input) => {
    const query = readString(input, "query");
    if (!query) return fail("search_codebase needs a non-empty `query`.");

    try {
      const snippets = await codebase.search(query, SEARCH_DEFAULT_RESULTS);
      return { ...succeed(formatSearchResult(query, snippets)), snippets };
    } catch (error) {
      if (!(error instanceof EmbeddingProviderError)) throw error;
      // Search stays down until someone fixes the account, so tell the
      // maintainers in the logs and tell the model not to keep retrying
      console.error(`[ChatAgent] Code search is down: ${error.message}`, {
        provider: error.provider,
        status: error.status,
      });
      return fail(
        `Code search is unavailable: ${error.message} Don't retry search_codebase; answer from what you know and say code search is down.`,
      );
    }
  },
});
