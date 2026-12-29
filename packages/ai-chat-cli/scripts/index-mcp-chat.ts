#!/usr/bin/env bun

/**
 * Builds the code index behind @Chat.
 *
 *   bun run chat:index [--project-root <dir>] [--chroma-url <url>]
 *     [--collection <name>] [--chunk-size <n>] [--chunk-overlap <n>]
 *     [--skip-delete | --no-delete]
 */

import path from "path";
import { parseArgs } from "util";
import {
  DEFAULT_CHROMA_URL,
  DEFAULT_COLLECTION_NAME,
  resolveEmbeddingProvider,
} from "@ai-chat/mcp-assistant";
import { createWorkspaceIndexer } from "@ai-chat/mcp-assistant/indexer";
import { getErrorMessage } from "../src/utils/errors.js";
import {
  DEFAULT_PROJECT_ROOT,
  isVectorStoreUnavailable,
  loadProjectEnv,
} from "./scriptSetup.js";

const toNumber = (value: string | undefined): number | undefined =>
  value ? parseInt(value, 10) : undefined;

const main = async (): Promise<void> => {
  const { values: flags } = parseArgs({
    options: {
      "chunk-size": { type: "string" },
      "chunk-overlap": { type: "string" },
      "chroma-url": { type: "string" },
      collection: { type: "string" },
      "project-root": { type: "string" },
      "skip-delete": { type: "boolean" },
      // The older name of --skip-delete
      "no-delete": { type: "boolean" },
    },
  });

  const projectRoot = path.resolve(
    flags["project-root"] ||
      process.env.CHAT_ASSISTANT_ROOT ||
      DEFAULT_PROJECT_ROOT,
  );
  loadProjectEnv(projectRoot);

  const chromaUrl =
    flags["chroma-url"] || process.env.CHROMA_URL || DEFAULT_CHROMA_URL;
  const collectionName =
    flags.collection ||
    process.env.CHAT_ASSISTANT_COLLECTION ||
    DEFAULT_COLLECTION_NAME;

  process.env.CHROMA_URL = chromaUrl;
  process.env.CHAT_ASSISTANT_COLLECTION = collectionName;

  const indexer = createWorkspaceIndexer({
    rootDir: projectRoot,
    chunkSize: toNumber(flags["chunk-size"]),
    chunkOverlap: toNumber(flags["chunk-overlap"]),
    chromaUrl,
    collectionName,
    skipDelete: Boolean(flags["skip-delete"] || flags["no-delete"]),
  });

  console.log(
    `🔍 Indexing ${projectRoot} with ${resolveEmbeddingProvider()} embeddings...`,
  );
  try {
    const result = await indexer.buildEmbeddingStore();
    console.log(
      `✅ Indexed ${result.chunks} chunks into collection "${result.collectionName}" at ${result.chromaUrl}`,
    );
  } catch (error) {
    if (!isVectorStoreUnavailable(error)) throw error;
    console.error(
      `index-mcp-chat: Unable to reach Chroma at ${chromaUrl}. Start the vector store (e.g. 'bun run docker:dev') or set CHROMA_URL before retrying.`,
    );
    process.exit(1);
  }
};

main().catch((error: unknown) => {
  console.error(`index-mcp-chat failed: ${getErrorMessage(error)}`);
  process.exit(1);
});
