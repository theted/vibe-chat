/**
 * Read-only views of the repository for @Chat: a file, a directory, a grep,
 * the git history. Each returns plain text sized for a model's context.
 */
import { readFile as readFileFromDisk } from "fs/promises";

import {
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
    raw = await readFileFromDisk(resolveInRepo(workspace.dir, relative));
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

  const lines = raw.toString("utf8").split("\n");
  const total = lines.length;
  const from = Math.max(1, startLine ?? 1);
  const requestedTo = Math.min(total, endLine ?? total);
  const to = Math.min(requestedTo, from + READ_FILE_MAX_LINES - 1);
  if (from > total) {
    throw new ReadToolError(`"${relative}" has only ${total} lines.`);
  }

  let bytes = 0;
  const numbered: string[] = [];
  for (let lineNumber = from; lineNumber <= to; lineNumber += 1) {
    const line = `${String(lineNumber).padStart(5)}\t${lines[lineNumber - 1]}`;
    bytes += line.length + 1;
    if (bytes > READ_FILE_MAX_BYTES) break;
    numbered.push(line);
  }
  const lastShown = from + numbered.length - 1;
  const header = `${relative} (lines ${from}-${lastShown} of ${total})`;
  const more =
    lastShown < requestedTo
      ? `\n[truncated: call read_file again with start_line ${lastShown + 1} for more]`
      : "";
  return `${header}\n${numbered.join("\n")}${more}`;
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
  const args = [
    "--line-number",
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
