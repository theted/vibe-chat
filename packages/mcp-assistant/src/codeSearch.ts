import type { CodeIndexStore } from "./codeIndexStore.js";
import { SEARCH_MAX_RESULTS } from "./constants.js";
import type { Embedder } from "./embeddings.js";

export type CodeSnippet = {
  relativePath: string;
  startLine: number | null;
  endLine: number | null;
  content: string;
  /** Squared L2 distance (Chroma's default metric): lower is closer */
  distance: number | null;
};

type SnippetMetadata = {
  relativePath?: string;
  startLine?: number;
  endLine?: number;
};

export class MissingIndexError extends Error {}

/** Semantic search over the Chroma index the WorkspaceIndexer builds. */
export class CodebaseSearch {
  constructor(
    private readonly index: CodeIndexStore,
    private readonly embedder: Embedder,
  ) {}

  async search(query: string, limit: number): Promise<CodeSnippet[]> {
    const collection = await this.index.find();
    if (!collection) {
      throw new MissingIndexError(
        `The code index "${this.index.collectionName}" has not been built yet.`,
      );
    }

    const queryEmbeddings = await this.embedder.embed([query]);
    const result = await this.index.withStableErrors(() =>
      collection.query<SnippetMetadata>({
        queryEmbeddings,
        nResults: Math.min(Math.max(1, limit), SEARCH_MAX_RESULTS),
        include: ["documents", "metadatas", "distances"],
      }),
    );
    const [documents = []] = result.documents;
    const [metadatas = []] = result.metadatas;
    const [distances = []] = result.distances;

    return documents.flatMap((content, position) => {
      if (!content) return [];
      const metadata = metadatas[position];
      return [
        {
          relativePath: metadata?.relativePath ?? "unknown",
          startLine: metadata?.startLine ?? null,
          endLine: metadata?.endLine ?? null,
          content,
          distance: distances[position] ?? null,
        },
      ];
    });
  }
}

const formatLocation = ({
  relativePath,
  startLine,
  endLine,
}: CodeSnippet): string =>
  startLine && endLine
    ? `${relativePath}:${startLine}-${endLine}`
    : relativePath;

/** Numbered chunks headed by `path:start-end`: what the agent and MCP clients read */
export const formatSearchResult = (
  query: string,
  snippets: CodeSnippet[],
): string =>
  snippets.length === 0
    ? `No indexed code matched "${query}".`
    : snippets
        .map(
          (snippet, index) =>
            `[${index + 1}] ${formatLocation(snippet)}\n${snippet.content}`,
        )
        .join("\n\n---\n\n");
