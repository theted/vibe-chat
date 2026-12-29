import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { createServer, type AddressInfo } from "net";
import { tmpdir } from "os";
import path from "path";

const APP = path.join(import.meta.dir, "app.ts");
const STARTUP_TIMEOUT_MS = 20_000;

const freePort = async (): Promise<number> => {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
};

/** The port the server says it listens on, started in a folder with a .env. */
const startInFolder = async (cwd: string, env: Record<string, string>) => {
  // --no-env-file: Bun would load the file itself and hide what Node does
  const server = Bun.spawn([process.execPath, "--no-env-file", APP], {
    cwd,
    env: { PATH: process.env.PATH ?? "", ...env },
    stdout: "pipe",
    stderr: "ignore",
  });
  const decoder = new TextDecoder();
  let output = "";
  try {
    for await (const chunk of server.stdout) {
      output += decoder.decode(chunk);
      const listening = /running on port (\d+)/.exec(output);
      if (listening) return Number(listening[1]);
    }
    throw new Error(`Server never listened:\n${output}`);
  } finally {
    server.kill();
    await server.exited;
  }
};

describe("server startup", () => {
  let folder: string | null = null;

  const writeDotenv = (content: string) => {
    folder = mkdtempSync(path.join(tmpdir(), "server-env-"));
    writeFileSync(path.join(folder, ".env"), content);
    return folder;
  };

  afterEach(() => {
    if (folder) rmSync(folder, { recursive: true, force: true });
  });

  it(
    "reads .env before the settings that load with its imports",
    async () => {
      const port = await freePort();

      expect(await startInFolder(writeDotenv(`PORT=${port}\n`), {})).toBe(port);
    },
    STARTUP_TIMEOUT_MS,
  );

  it(
    "lets the process environment win over .env",
    async () => {
      const port = await freePort();
      const cwd = writeDotenv("PORT=1\n");

      expect(await startInFolder(cwd, { PORT: String(port) })).toBe(port);
    },
    STARTUP_TIMEOUT_MS,
  );
});
