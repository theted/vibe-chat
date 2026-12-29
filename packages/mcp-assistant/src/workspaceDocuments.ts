import fs from "fs/promises";
import path from "path";
import { createHash } from "crypto";
import fg from "fast-glob";

import {
  chunkContent,
  type ChunkOptions,
  type ContentChunk,
} from "./chunkContent.js";
import {
  IGNORED_PATHS,
  INDEX_FORMAT_VERSION,
  INDEXED_EXTENSIONS,
} from "./constants.js";

type FileInfo = {
  componentName?: string;
  fileType: string;
  isReactComponent?: boolean;
};

export type WorkspaceDocument = {
  content: string;
  /** Stored in Chroma: changing a key here needs an INDEX_FORMAT_VERSION bump */
  metadata: FileInfo & Omit<ContentChunk, "content"> & { relativePath: string };
};

export type WorkspaceScanOptions = ChunkOptions & {
  /** Folded into the fingerprint: a different embedder needs a rebuild too */
  embedderId: string;
};

type WorkspaceFile = {
  relativePath: string;
  content: string;
};

// Lone UTF-16 surrogates break JSON serialisation of the Chroma request;
// toWellFormed (Bun, Node 20+) swaps them for U+FFFD
const sanitizeText = (text: string): string =>
  (text as string & { toWellFormed: () => string }).toWellFormed();

const EXPORTED_NAME =
  /(?:export\s+(?:default\s+)?(?:function|const)\s+(\w+)|const\s+(\w+)\s*=.*?(?:React\.)?(?:memo|forwardRef))/;
const REACT_IMPORTS = ["import React", "from 'react'", 'from "react"'];

// Unknown facts are left out: Chroma metadata has no place for undefined
const describeFile = ({ relativePath, content }: WorkspaceFile): FileInfo => {
  const [, exportedName, wrappedName] = content.match(EXPORTED_NAME) ?? [];
  const componentName = exportedName || wrappedName;
  const usesReact = REACT_IMPORTS.some((text) => content.includes(text));
  return {
    ...(componentName && { componentName }),
    fileType: path.extname(relativePath),
    ...(usesReact && { isReactComponent: true }),
  };
};

const readWorkspaceFiles = async (
  rootDir: string,
): Promise<WorkspaceFile[]> => {
  const patterns = INDEXED_EXTENSIONS.map((extension) => `**/*${extension}`);
  const filePaths = await fg(patterns, {
    cwd: rootDir,
    absolute: true,
    ignore: IGNORED_PATHS,
    dot: false,
    followSymbolicLinks: false,
  });
  // Sorted so the fingerprint doesn't depend on filesystem walk order
  filePaths.sort();

  const files: WorkspaceFile[] = [];
  for (const absolutePath of filePaths) {
    try {
      const rawContent = await fs.readFile(absolutePath, "utf8");
      files.push({
        relativePath: sanitizeText(path.relative(rootDir, absolutePath)),
        content: sanitizeText(rawContent),
      });
    } catch (error) {
      console.warn(
        `[MCP] Failed to read ${absolutePath}: ${(error as Error).message}`,
      );
    }
  }
  return files;
};

const fingerprintFiles = (
  files: WorkspaceFile[],
  { embedderId, chunkSize, chunkOverlap }: WorkspaceScanOptions,
): string => {
  const hash = createHash("sha256");
  hash.update(
    JSON.stringify({
      formatVersion: INDEX_FORMAT_VERSION,
      embedderId,
      chunkSize,
      chunkOverlap,
    }),
  );
  for (const { relativePath, content } of files) {
    hash.update(relativePath).update("\0").update(content).update("\0");
  }
  return hash.digest("hex");
};

const chunkFile = (
  file: WorkspaceFile,
  options: ChunkOptions,
): WorkspaceDocument[] => {
  const fileInfo = describeFile(file);
  return chunkContent(file.content, options).map(({ content, ...lines }) => ({
    // Again: a chunk boundary can cut a surrogate pair in half
    content: sanitizeText(content),
    metadata: { relativePath: file.relativePath, ...lines, ...fileInfo },
  }));
};

/** Hash of everything the index is built from; cheap enough to run at startup. */
export const computeWorkspaceFingerprint = async (
  rootDir: string,
  options: WorkspaceScanOptions,
): Promise<string> =>
  fingerprintFiles(await readWorkspaceFiles(rootDir), options);

export const buildWorkspaceDocuments = async (
  rootDir: string,
  options: WorkspaceScanOptions,
): Promise<{ documents: WorkspaceDocument[]; fingerprint: string }> => {
  const files = await readWorkspaceFiles(rootDir);
  return {
    documents: files.flatMap((file) => chunkFile(file, options)),
    fingerprint: fingerprintFiles(files, options),
  };
};
