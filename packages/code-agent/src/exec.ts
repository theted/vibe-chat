import { execFile } from "child_process";

export type ExecResult = { stdout: string; stderr: string; code: number };

/**
 * Runs a command without a shell (arguments are never interpolated, so
 * model-supplied patterns and paths can't inject anything) and resolves
 * with its exit code instead of throwing: rg exits 1 for "no matches".
 */
export const run = (
  command: string,
  args: string[],
  { cwd, timeoutMs }: { cwd: string; timeoutMs: number },
): Promise<ExecResult> =>
  new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const code = (error as { code?: unknown } | null)?.code;
        if (error && typeof code !== "number") {
          // Spawn failure (ENOENT) or timeout kill: not a normal exit
          reject(
            new Error(`${command} ${args[0] ?? ""} failed: ${error.message}`),
          );
          return;
        }
        resolve({
          stdout: String(stdout),
          stderr: String(stderr),
          code: typeof code === "number" ? code : 0,
        });
      },
    );
  });
