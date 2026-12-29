import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import fs from "fs";
import path from "path";
import { CliSandbox } from "../helpers/runCli.js";

const SCREENSAVER = path.resolve(
  import.meta.dir,
  "../../src/play-screensaver.ts",
);
const ENTER = "\r";
const CTRL_C = "\u0003";

let sandbox: CliSandbox;
beforeEach(() => {
  sandbox = new CliSandbox();
  sandbox.writeConversation("chat.json", { messages: [] });
  // Stands in for the built play.js: a playback that never ends by itself
  fs.mkdirSync(path.join(sandbox.dir, "dist"));
  fs.writeFileSync(
    path.join(sandbox.dir, "dist", "play.js"),
    'console.log("PLAYING"); setInterval(() => {}, 1000);',
  );
});
afterEach(() => sandbox.remove());

describe("play-screensaver", () => {
  it("skips on Enter and stops on Ctrl+C", async () => {
    let output = "";
    let playbacks = 0;
    const child = Bun.spawn([process.execPath, SCREENSAVER], {
      cwd: sandbox.dir,
      terminal: {
        data: (terminal, chunk) => {
          output += new TextDecoder().decode(chunk);
          const started = output.split("PLAYING").length - 1;
          if (started === playbacks) return;
          playbacks = started;
          terminal.write(playbacks === 1 ? ENTER : CTRL_C);
        },
      },
    });

    expect(await child.exited).toBe(0);
    expect(playbacks).toBe(2);
    expect(output).toContain("Screensaver stopped.");
  });
});
