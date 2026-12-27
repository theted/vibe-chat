import path from "path";

import { BLOCKED_PATH_PATTERNS } from "./constants.js";

export class RepoPathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepoPathError";
  }
}

/**
 * Turns a model-supplied path into a repo-relative one, refusing anything
 * that escapes the checkout or points at git internals or .env files.
 * Leading "./" and "/" are tolerated: models often write paths that way.
 */
export const toRepoRelativePath = (input: string | undefined): string => {
  const trimmed = (input ?? "").trim().replace(/^\/+/, "");
  if (!trimmed || trimmed === ".") return "";
  const normalized = path.posix.normalize(trimmed).replace(/\/+$/, "");
  if (normalized === ".." || normalized.startsWith("../")) {
    throw new RepoPathError(`"${input}" is outside the repository.`);
  }
  if (BLOCKED_PATH_PATTERNS.some((pattern) => pattern.test(normalized))) {
    throw new RepoPathError(`"${input}" can't be read through this tool.`);
  }
  return normalized === "." ? "" : normalized;
};

/** Absolute path inside `root` for a repo-relative path. */
export const resolveInRepo = (root: string, relative: string): string => {
  const absolute = path.resolve(root, relative);
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (absolute !== root && !absolute.startsWith(rootWithSep)) {
    throw new RepoPathError(`"${relative}" is outside the repository.`);
  }
  return absolute;
};
