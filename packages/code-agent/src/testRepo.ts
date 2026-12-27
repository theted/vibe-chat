/** Test helper: a throwaway git repo with a few tracked files. */
import { execFileSync } from "child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";

export const FILES: Record<string, string> = {
  "README.md": "# Demo\n",
  "packages/server/src/app.ts": Array.from(
    { length: 30 },
    (_, index) => `const line${index + 1} = ${index + 1};`,
  ).join("\n"),
  "packages/server/src/config.ts": "export const CHAT_COOLDOWN_MS = 120_000;\n",
  "packages/client/src/App.tsx": "export const App = () => null;\n",
  ".github/workflows/ci.yml": "name: CI\n",
};

export const createTestRepo = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "code-agent-test-"));
  Object.entries(FILES).forEach(([file, content]) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  });
  writeFileSync(path.join(dir, ".env"), "SECRET=1\n");
  writeFileSync(path.join(dir, ".gitignore"), ".env\n");
  symlinkSync(".env", path.join(dir, "env-link"));
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  git("init", "--quiet", "--initial-branch=master");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "--quiet",
    "-m",
    "Initial commit",
  );
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
};
