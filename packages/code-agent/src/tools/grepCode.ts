/** grep_code: ripgrep over the checkout. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  GREP_MAX_LINE_CHARS,
  GREP_MAX_MATCHES,
  GREP_TIMEOUT_MS,
} from "../constants.js";
import { run } from "../exec.js";
import { resolveRealInRepo, toRepoRelativePath } from "../repoPaths.js";
import type { Workspace } from "../workspace.js";
import { guarded, READ_ONLY, ReadToolError } from "./shared.js";

const GREP_MAX_MATCHES_PER_FILE = 20;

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
      await resolveRealInRepo(workspace.dir, relative);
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

export const registerGrepCode = (server: McpServer, workspace: Workspace) => {
  server.registerTool(
    "grep_code",
    {
      title: "Search file contents",
      description:
        "Regex search (ripgrep) over the repository's files; returns `path:line:text` matches. " +
        "Best for exact identifiers, strings and config keys, e.g. 'CHAT_ASSISTANT_AI_COOLDOWN_MS' or 'socket\\.on\\(\"join'. For concepts, search_codebase is better.",
      inputSchema: {
        pattern: z
          .string()
          .min(1)
          .describe(
            "Rust regex syntax. Escape regex characters for a literal match.",
          ),
        path: z
          .string()
          .optional()
          .describe(
            "Optional file or directory to limit the search, e.g. 'packages/server'.",
          ),
        ignore_case: z
          .boolean()
          .optional()
          .describe("Case-insensitive match (default false)."),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "grep_code",
      ({ pattern, path, ignore_case }) =>
        grepCode(workspace, { pattern, path, ignoreCase: ignore_case }),
      workspace,
    ),
  );
};
