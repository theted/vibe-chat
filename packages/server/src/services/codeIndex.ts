/**
 * The Chroma code index behind @Chat: check its freshness, rebuild it in the
 * background and remember whether it can be searched.
 */
import { MCP_ERROR_CODES } from "@ai-chat/mcp-assistant";
import {
  createWorkspaceIndexer,
  type IndexFreshness,
} from "@ai-chat/mcp-assistant/indexer";

import { withTimeout } from "@/utils/promiseUtils.js";

const INDEX_CHECK_TIMEOUT_MS = 15_000;

export type CodeIndexOptions = {
  rootDir: string;
  chromaUrl: string;
  collectionName: string;
  /** Rebuild a missing or stale index without being asked. */
  autoIndex: boolean;
};

type ErrorWithCode = Error & { code?: string };

const isStoreUnavailable = (error: unknown): boolean =>
  (error as ErrorWithCode)?.code === MCP_ERROR_CODES.VECTOR_STORE_UNAVAILABLE;

export class CodeIndex {
  private options: CodeIndexOptions;
  private isSearchable = false;
  private build: Promise<void> | null = null;
  private check: Promise<void> | null = null;

  constructor(options: CodeIndexOptions) {
    this.options = options;
  }

  /**
   * Checks the index and starts a rebuild if it's missing or stale. Never
   * throws: the agent can still answer web questions without the index.
   */
  refresh(): Promise<void> {
    this.check ??= this.runCheck().finally(() => {
      this.check = null;
    });
    return this.check;
  }

  /** What to wait for before answering a question. */
  async settle(): Promise<void> {
    // A rebuild deletes and refills the collection; answering mid-build
    // would search a half-empty index
    if (this.build) {
      await this.build;
    } else if (!this.isSearchable) {
      // Chroma may have come up after the server did - retry in the
      // background; this answer goes ahead without code search if needed
      void this.refresh();
    }
  }

  private async runCheck(): Promise<void> {
    if (this.build) return;
    try {
      const freshness = await this.checkFreshness();
      this.isSearchable = freshness !== "missing";
      console.info(`[ChatAssistant] Code index is ${freshness}.`);
      if (freshness !== "current") {
        this.rebuild(freshness);
      }
    } catch (error) {
      this.handleCheckError(error);
    }
  }

  private createIndexer() {
    const { rootDir, chromaUrl, collectionName } = this.options;
    return createWorkspaceIndexer({ rootDir, chromaUrl, collectionName });
  }

  /** Throws E_VECTOR_STORE_UNAVAILABLE when Chroma doesn't answer in time. */
  private checkFreshness(): Promise<IndexFreshness> {
    return withTimeout(
      this.createIndexer().checkFreshness(),
      INDEX_CHECK_TIMEOUT_MS,
      () => {
        const error: ErrorWithCode = new Error(
          `Timed out after ${INDEX_CHECK_TIMEOUT_MS}ms while contacting the Chroma vector store at ${this.options.chromaUrl}.`,
        );
        error.code = MCP_ERROR_CODES.VECTOR_STORE_UNAVAILABLE;
        return error;
      },
    );
  }

  private handleCheckError(error: unknown): void {
    if (isStoreUnavailable(error)) {
      this.isSearchable = false;
      console.warn(
        `[ChatAssistant] Vector store unreachable (${(error as Error).message}). @Chat will answer without code search until Chroma is back.`,
      );
      return;
    }

    console.warn("[ChatAssistant] Unable to check the code index:", error);
  }

  private rebuild(freshness: "missing" | "stale"): void {
    if (!this.options.autoIndex) {
      console.warn(
        `[ChatAssistant] Code index is ${freshness} and CHAT_ASSISTANT_AUTO_INDEX is off. Rebuild it with 'bun run chat:index', or set CHAT_ASSISTANT_AUTO_INDEX=true.`,
      );
      return;
    }

    console.info(
      `[ChatAssistant] Rebuilding ${freshness} code index in the background...`,
    );
    this.build = this.runBuild()
      .catch((error: unknown) => {
        console.error("[ChatAssistant] Background index build failed:", error);
      })
      .finally(() => {
        this.build = null;
      });
  }

  private async runBuild(): Promise<void> {
    const result = await this.createIndexer().buildEmbeddingStore();
    console.info(
      `[ChatAssistant] Indexed ${result.chunks} chunks into "${result.collectionName}" at ${result.chromaUrl}`,
    );
    this.isSearchable = true;
  }
}
