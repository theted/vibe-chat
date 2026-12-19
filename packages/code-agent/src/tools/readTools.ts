/**
 * Read-only views of the repository for @Chat: a file, a directory, a grep,
 * the git history. Each returns plain text sized for a model's context.
 */
import { readFile as readFileFromDisk, realpath } from "fs/promises";
import path from "path";

import {
  BLOCKED_PATH_PATTERNS,
  GIT_LOG_DEFAULT_LIMIT,
  GIT_LOG_MAX_LIMIT,
  GREP_MAX_LINE_CHARS,
  GREP_MAX_MATCHES,
  GREP_TIMEOUT_MS,
  LIST_FILES_MAX_RESULTS,
  READ_FILE_MAX_BYTES,
  READ_FILE_MAX_LINES,
} from "../constants.js";
import { run } from "../exec.js";
import {
  RepoPathError,
  resolveInRepo,
  toRepoRelativePath,
} from "../repoPaths.js";
import type { Workspace } from "../workspace.js";

const GREP_MAX_MATCHES_PER_FILE = 20;

export class ReadToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReadToolError";
  }
}

const trackedFiles = async (
  workspace: Workspace,
  pathspec: string,
): Promise<string[]> => {
  const { stdout } = await workspace.git(["ls-files", "-z", "--", pathspec]);
  return stdout.split("\0").filter(Boolean);
};

/**
 * The checked path after following symlinks, so a link can't lead to a
 * blocked file (.env, .git) or out of the checkout.
 */
const resolveReal = async (root: string, relative: string): Promise<string> => {
  const absolute = resolveInRepo(root, relative);
  // Fails closed: a missing path throws here (ENOENT, reported by the
  // caller) instead of being opened unchecked
  const real = await realpath(absolute);
  const realRoot = await realpath(root);
  const realRelative = path.relative(realRoot, real).split(path.sep).join("/");
  if (
    realRelative === ".." ||
    realRelative.startsWith("../") ||
    path.isAbsolute(realRelative) ||
    BLOCKED_PATH_PATTERNS.some((pattern) => pattern.test(realRelative))
  ) {
    throw new RepoPathError(`"${relative}" can't be read through this tool.`);
  }
  return real;
};

/** Numbered lines (`  12\tcode`), so answers can cite exact line ranges. */
export const readFile = async (
  workspace: Workspace,
  {
    path: inputPath,
    startLine,
    endLine,
  }: { path: string; startLine?: number; endLine?: number },
): Promise<string> => {
  const relative = toRepoRelativePath(inputPath);
  if (!relative) throw new RepoPathError("read_file needs a file path.");

  let raw: Buffer;
  try {
    raw = await readFileFromDisk(await resolveReal(workspace.dir, relative));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      throw new ReadToolError(
        `No file at "${relative}". Use list_files or grep_code to find the right path.`,
      );
    }
    if (code === "EISDIR") {
      throw new ReadToolError(`"${relative}" is a directory; use list_files.`);
    }
    throw error;
  }
  if (raw.includes(0)) {
    throw new ReadToolError(`"${relative}" is a binary file.`);
  }

  const text = raw.toString("utf8");
  // A terminal newline ends the last line; it doesn't start another
  const lines = (text.endsWith("\n") ? text.slice(0, -1) : text).split("\n");
  const total = lines.length;
  const from = Math.max(1, startLine ?? 1);
  const requestedTo = Math.min(total, endLine ?? total);
  const to = Math.min(requestedTo, from + READ_FILE_MAX_LINES - 1);
  if (from > total) {
    throw new ReadToolError(`"${relative}" has only ${total} lines.`);
  }
  if (endLine !== undefined && endLine < from) {
    throw new ReadToolError(
      `end_line ${endLine} is before start_line ${from}.`,
    );
  }

  let bytes = 0;
  const numbered: string[] = [];
  for (let lineNumber = from; lineNumber <= to; lineNumber += 1) {
    const line = `${String(lineNumber).padStart(5)}\t${lines[lineNumber - 1]}`;
    bytes += Buffer.byteLength(line, "utf8") + 1;
    if (bytes > READ_FILE_MAX_BYTES) break;
    numbered.push(line);
  }
  // One line over the whole budget: show its start rather than nothing,
  // so the continuation moves on instead of repeating this line
  const isOversizedLine = numbered.length === 0;
  if (isOversizedLine) {
    const line = `${String(from).padStart(5)}\t${lines[from - 1]}`;
    numbered.push(
      Buffer.from(line, "utf8")
        .subarray(0, READ_FILE_MAX_BYTES)
        .toString("utf8"),
    );
  }
  const lastShown = from + numbered.length - 1;
  const header = `${relative} (lines ${from}-${lastShown} of ${total})`;
  const oversized = isOversizedLine
    ? `\n[line ${from} is longer than ${READ_FILE_MAX_BYTES} bytes; only its start is shown]`
    : "";
  const more =
    lastShown < requestedTo
      ? `\n[truncated: call read_file again with start_line ${lastShown + 1} for more]`
      : "";
  return `${header}\n${numbered.join("\n")}${oversized}${more}`;
};

/**
 * Without a glob: the directory's direct entries (subdirectories end in /),
 * like `ls`. With a glob: every tracked file under the directory matching it.
 * Only git-tracked files, so node_modules and build output never show up.
 */
export const listFiles = async (
  workspace: Workspace,
  { dir, glob }: { dir?: string; glob?: string },
): Promise<string> => {
  const base = toRepoRelativePath(dir);
  const prefix = base ? `${base}/` : "";

  if (glob?.trim()) {
    const files = await trackedFiles(
      workspace,
      `:(glob)${prefix}${glob.trim()}`,
    );
    if (files.length === 0)
      return `No tracked files match "${prefix}${glob.trim()}".`;
    const shown = files.slice(0, LIST_FILES_MAX_RESULTS);
    const more =
      files.length > shown.length
        ? `\n[${files.length - shown.length} more not shown; narrow the glob]`
        : "";
    return `${files.length} files:\n${shown.join("\n")}${more}`;
  }

  const files = await trackedFiles(workspace, base || ".");
  if (files.length === 0) {
    throw new ReadToolError(`No tracked files under "${base || "."}".`);
  }
  const entries = [
    ...new Set(
      files.map((file) => {
        const rest = file.slice(prefix.length);
        const slash = rest.indexOf("/");
        return slash === -1 ? rest : `${rest.slice(0, slash)}/`;
      }),
    ),
  ].sort(
    (a, b) =>
      Number(b.endsWith("/")) - Number(a.endsWith("/")) || a.localeCompare(b),
  );
  return `${base || "."}/ (${entries.length} entries)\n${entries.slice(0, LIST_FILES_MAX_RESULTS).join("\n")}`;
};

/** ripgrep over the checkout, hidden dirs included (.github) but not .git or .env files. */
export const grepCode = async (
  workspace: Workspace,
  {
    pattern,
    path: inputPath,
    ignoreCase,
  }: { pattern: string; path?: string; ignoreCase?: boolean },
): Promise<string> => {
  if (!pattern?.trim()) throw new ReadToolError("grep_code needs a pattern.");
  const relative = toRepoRelativePath(inputPath);
  if (relative) {
    // ripgrep follows a symlink named as its operand, so check where it leads
    try {
      await resolveReal(workspace.dir, relative);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw new ReadToolError(
          `No file or directory at "${relative}". Use list_files to find the right path.`,
        );
      }
      throw error;
    }
  }
  const args = [
    // An operator's ripgrep config could turn on --follow, which would
    // search linked targets the checks above never see
    "--no-config",
    "--line-number",
    "--with-filename",
    "--no-heading",
    "--color=never",
    "--hidden",
    "--glob=!.git",
    "--glob=!**/.env*",
    `--max-columns=${GREP_MAX_LINE_CHARS}`,
    "--max-columns-preview",
    `--max-count=${GREP_MAX_MATCHES_PER_FILE}`,
    ...(ignoreCase ? ["--ignore-case"] : []),
    "-e",
    pattern,
    "--",
    relative || ".",
  ];
  const { stdout, stderr, code } = await run("rg", args, {
    cwd: workspace.dir,
    timeoutMs: GREP_TIMEOUT_MS,
  });
  if (code === 1)
    return `No matches for /${pattern}/${relative ? ` in ${relative}` : ""}.`;
  if (code !== 0)
    throw new ReadToolError(
      `grep_code failed: ${stderr.trim() || `exit ${code}`}`,
    );

  const matches = stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => line.replace(/^\.\//, ""));
  const shown = matches.slice(0, GREP_MAX_MATCHES);
  const more =
    matches.length > shown.length
      ? `\n[${matches.length - shown.length} more matches not shown; narrow the pattern or path]`
      : "";
  return `${shown.join("\n")}${more}`;
};

export const gitLog = async (
  workspace: Workspace,
  { path: inputPath, limit }: { path?: string; limit?: number },
): Promise<string> => {
  const relative = toRepoRelativePath(inputPath);
  const count = Math.min(
    Math.max(1, limit ?? GIT_LOG_DEFAULT_LIMIT),
    GIT_LOG_MAX_LIMIT,
  );
  const { stdout } = await workspace.git([
    "log",
    `-n${count}`,
    "--date=short",
    "--pretty=format:%h %ad %an: %s",
    "--",
    relative || ".",
  ]);
  return stdout.trim() || `No commits touch "${relative}".`;
};
