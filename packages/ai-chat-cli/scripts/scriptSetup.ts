/** What the @Chat scripts share: finding the repo, its .env, and errors. */

import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { MCP_ERROR_CODES, findWorkspaceRoot } from "@ai-chat/mcp-assistant";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

/** The repo these scripts belong to. */
export const DEFAULT_PROJECT_ROOT =
  findWorkspaceRoot(SCRIPT_DIR) ?? process.cwd();

/** Loads a project's .env; variables that are already set win. */
export const loadProjectEnv = (projectRoot: string): void => {
  dotenv.config({ path: path.join(projectRoot, ".env") });
};

/** Whether an error means that Chroma could not be reached. */
export const isVectorStoreUnavailable = (error: unknown): boolean =>
  (error as { code?: unknown } | null)?.code ===
  MCP_ERROR_CODES.VECTOR_STORE_UNAVAILABLE;
