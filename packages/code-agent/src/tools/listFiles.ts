/** list_files: the repository's tracked files. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { LIST_FILES_MAX_RESULTS } from "../constants.js";
import { toRepoRelativePath } from "../repoPaths.js";
import type { Workspace } from "../workspace.js";
import { guarded, READ_ONLY, ReadToolError } from "./shared.js";

const trackedFiles = async (
  workspace: Workspace,
  pathspec: string,
): Promise<string[]> => {
  const { stdout } = await workspace.git(["ls-files", "-z", "--", pathspec]);
  return stdout.split("\0").filter(Boolean);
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

export const registerListFiles = (server: McpServer, workspace: Workspace) => {
  server.registerTool(
    "list_files",
    {
      title: "List files",
      description:
        "List the repository's tracked files. With only `dir`: that directory's entries (subdirectories end in /). " +
        "With `glob`: every file under `dir` matching it, e.g. '**/*.test.ts'. Use it to find where things live when you know the area but not the file.",
      inputSchema: {
        dir: z
          .string()
          .optional()
          .describe(
            "Directory relative to the repo root, e.g. 'packages/client/src'. Empty for the root.",
          ),
        glob: z
          .string()
          .optional()
          .describe(
            "Optional glob under dir, e.g. '**/*.tsx'. Use ** to match nested folders.",
          ),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "list_files",
      ({ dir, glob }) => listFiles(workspace, { dir, glob }),
      workspace,
    ),
  );
};
