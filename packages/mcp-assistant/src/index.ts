import {
  EMBEDDING_STORE_MISSING_CODE,
  VECTOR_STORE_UNAVAILABLE_CODE,
} from "./constants.js";
import type { CodeIndexLocation } from "./codeIndexStore.js";
import { ChatAssistantEngine } from "./engine.js";

/**
 * Create the @Chat assistant engine. (Name kept from the original
 * local-code server so existing callers don't change.)
 */
export const createLocalCodeMcpServer = (
  options: CodeIndexLocation = {},
): ChatAssistantEngine => new ChatAssistantEngine(options);

export const MCP_ERROR_CODES = {
  VECTOR_STORE_UNAVAILABLE: VECTOR_STORE_UNAVAILABLE_CODE,
  EMBEDDING_STORE_MISSING: EMBEDDING_STORE_MISSING_CODE,
} as const;

export { DEFAULT_CHROMA_URL, DEFAULT_COLLECTION_NAME } from "./constants.js";
export { resolveEmbeddingProvider } from "./embeddings.js";
export type { IssueRequestContext } from "./engine.js";
export { findWorkspaceRoot } from "./workspaceRoot.js";
