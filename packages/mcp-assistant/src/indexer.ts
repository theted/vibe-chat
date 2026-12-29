import path from "path";
import { existsSync } from "fs";
import { randomUUID } from "crypto";

import { type CodeIndexLocation, CodeIndexStore } from "./codeIndexStore.js";
import {
  DEFAULT_CHUNK_OVERLAP,
  DEFAULT_CHUNK_SIZE,
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_MODEL_METADATA_KEY,
  FINGERPRINT_METADATA_KEY,
} from "./constants.js";
import { createEmbedder, type Embedder } from "./embeddings.js";
import {
  buildWorkspaceDocuments,
  computeWorkspaceFingerprint,
  type WorkspaceDocument,
  type WorkspaceScanOptions,
} from "./workspaceDocuments.js";

type EmbeddingStoreResult = {
  chunks: number;
  collectionName: string;
  chromaUrl: string;
};

export type IndexFreshness = "missing" | "stale" | "current";

export type WorkspaceIndexerOptions = CodeIndexLocation & {
  rootDir?: string;
  chunkSize?: number;
  chunkOverlap?: number;
  /** Add to the existing collection instead of replacing it */
  skipDelete?: boolean;
  embedder?: Embedder;
};

/**
 * Builds and manages an embedding index for the local workspace.
 */
class WorkspaceIndexer {
  private readonly rootDir: string;
  private readonly index: CodeIndexStore;
  private readonly skipDelete: boolean;
  private readonly embedder: Embedder;
  private readonly scanOptions: WorkspaceScanOptions;

  constructor({
    rootDir = process.cwd(),
    chunkSize = DEFAULT_CHUNK_SIZE,
    chunkOverlap = DEFAULT_CHUNK_OVERLAP,
    skipDelete = false,
    embedder = createEmbedder(),
    ...location
  }: WorkspaceIndexerOptions) {
    this.rootDir = path.resolve(rootDir);
    this.index = new CodeIndexStore(location);
    this.skipDelete = skipDelete;
    this.embedder = embedder;
    this.scanOptions = { chunkSize, chunkOverlap, embedderId: embedder.id };
  }

  /** Compares the stored fingerprint against the files on disk. */
  async checkFreshness(): Promise<IndexFreshness> {
    const collection = await this.index.find();
    if (!collection) return "missing";

    const current = await computeWorkspaceFingerprint(
      this.rootDir,
      this.scanOptions,
    );
    return collection.metadata?.[FINGERPRINT_METADATA_KEY] === current
      ? "current"
      : "stale";
  }

  async buildEmbeddingStore(): Promise<EmbeddingStoreResult> {
    if (!existsSync(this.rootDir)) {
      throw new Error(`Root directory not found: ${this.rootDir}`);
    }

    const { documents, fingerprint } = await buildWorkspaceDocuments(
      this.rootDir,
      this.scanOptions,
    );
    if (documents.length === 0) {
      throw new Error("No indexable documents were found in the workspace.");
    }

    await this.index.assertReachable();
    // Embed everything before touching the old index: a provider that fails
    // (quota, outage) must not leave @Chat with no code search at all
    const batches = await this.embedInBatches(documents);

    await this.deleteOldIndex();
    const collection = await this.index.findOrCreate();
    for (const batch of batches) {
      await collection.add(batch);
    }

    // Written last: a build that dies midway leaves no fingerprint, so the
    // next startup sees it as stale and rebuilds
    await collection.modify({
      metadata: {
        [FINGERPRINT_METADATA_KEY]: fingerprint,
        [EMBEDDING_MODEL_METADATA_KEY]: this.embedder.id,
      },
    });

    const { collectionName, chromaUrl } = this.index;
    return { chunks: documents.length, collectionName, chromaUrl };
  }

  /** Every document with its vector, grouped the way Chroma receives them. */
  private async embedInBatches(documents: WorkspaceDocument[]) {
    const batches = [];
    for (
      let start = 0;
      start < documents.length;
      start += EMBEDDING_BATCH_SIZE
    ) {
      const batch = documents.slice(start, start + EMBEDDING_BATCH_SIZE);
      const texts = batch.map(({ content }) => content);
      batches.push({
        ids: batch.map(() => randomUUID()),
        embeddings: await this.embedder.embed(texts),
        documents: texts,
        metadatas: batch.map(({ metadata }) => metadata),
      });
    }
    return batches;
  }

  private async deleteOldIndex(): Promise<void> {
    const { collectionName } = this.index;
    if (this.skipDelete) {
      console.info(
        `[MCP] Skipping delete step for collection "${collectionName}" (skip-delete enabled).`,
      );
      return;
    }
    if (await this.index.delete()) {
      console.info(
        `[MCP] Deleted existing Chroma collection "${collectionName}".`,
      );
    }
  }
}

export const createWorkspaceIndexer = (
  options: WorkspaceIndexerOptions = {},
): WorkspaceIndexer => new WorkspaceIndexer(options);
