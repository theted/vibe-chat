/** read_file: one file, with line numbers, sized for a model's context. */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readFile as readFileFromDisk } from "fs/promises";
import { z } from "zod";

import { READ_FILE_MAX_BYTES, READ_FILE_MAX_LINES } from "../constants.js";
import {
  RepoPathError,
  resolveRealInRepo,
  toRepoRelativePath,
} from "../repoPaths.js";
import type { Workspace } from "../workspace.js";
import { guarded, READ_ONLY, ReadToolError } from "./shared.js";

const numberLine = (lines: string[], lineNumber: number) =>
  `${String(lineNumber).padStart(5)}\t${lines[lineNumber - 1]}`;

/** Lines `from`..`to`, numbered, stopping at the byte budget. */
const numberLines = (lines: string[], from: number, to: number) => {
  let bytes = 0;
  const numbered: string[] = [];
  for (let lineNumber = from; lineNumber <= to; lineNumber += 1) {
    const line = numberLine(lines, lineNumber);
    bytes += Buffer.byteLength(line, "utf8") + 1;
    if (bytes > READ_FILE_MAX_BYTES) break;
    numbered.push(line);
  }
  if (numbered.length > 0) return { numbered, isOversizedLine: false };
  // One line over the whole budget: show its start rather than nothing,
  // so the continuation moves on instead of repeating this line
  const start = Buffer.from(numberLine(lines, from), "utf8")
    .subarray(0, READ_FILE_MAX_BYTES)
    .toString("utf8");
  return { numbered: [start], isOversizedLine: true };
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
    raw = await readFileFromDisk(
      await resolveRealInRepo(workspace.dir, relative),
    );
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

  const { numbered, isOversizedLine } = numberLines(lines, from, to);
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

export const registerReadFile = (server: McpServer, workspace: Workspace) => {
  server.registerTool(
    "read_file",
    {
      title: "Read a file",
      description:
        "Read one file from Vibe Chat's repository, with line numbers. Long files come back in pieces: ask for a line range, or continue from where the result says it stopped. " +
        "Call it after search_codebase, grep_code or list_files has told you which file matters, and before stating how that code works.",
      inputSchema: {
        path: z
          .string()
          .describe(
            "Path relative to the repo root, e.g. 'packages/server/src/app.ts'.",
          ),
        start_line: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("First line to return (default 1)."),
        end_line: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            "Last line to return (default: end of file, up to the size cap).",
          ),
      },
      annotations: READ_ONLY,
    },
    guarded(
      "read_file",
      ({ path, start_line, end_line }) =>
        readFile(workspace, { path, startLine: start_line, endLine: end_line }),
      workspace,
    ),
  );
};
