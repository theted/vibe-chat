import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CliSandbox } from "../helpers/runCli.js";
import {
  NAMED_CONVERSATION,
  NAMELESS_CONVERSATION,
} from "../helpers/savedConversations.js";

const FAST = { PLAY_TYPING_DELAY_MS: "0", PLAY_BETWEEN_MESSAGES_MS: "0" };
const ANSI_COLOR = new RegExp(`${String.fromCharCode(27)}\\[\\d+m`, "g");

let sandbox: CliSandbox;
beforeEach(() => {
  sandbox = new CliSandbox();
});
afterEach(() => sandbox.remove());

const play = (...args: string[]) =>
  sandbox.run(args, { entry: "src/play.ts", env: FAST });

describe("play", () => {
  it("replays a saved conversation with coloured speakers", async () => {
    sandbox.writeConversation("old.json", NAMED_CONVERSATION);
    const { stdout, exitCode } = await play("conversations/old.json");
    expect(exitCode).toBe(0);
    expect(stdout).toMatch(ANSI_COLOR);
    expect(stdout.replace(ANSI_COLOR, "")).toBe(
      [
        "",
        "Playing conversation: old.json",
        "Topic: Tabs or spaces?",
        "",
        "[User] Tabs or spaces?",
        "[OpenAI (gpt-4o)] Tabs.",
        "[Anthropic (claude-opus-5-6)] Spaces.",
        "[OpenAI (gpt-4o)] Why?",
        "",
        "Playback finished.",
        "",
        "",
      ].join("\n"),
    );
  });

  it("replays a file without names", async () => {
    sandbox.writeConversation("old.json", NAMELESS_CONVERSATION);
    const { stdout, exitCode } = await play("conversations/old.json");
    expect(exitCode).toBe(0);
    expect(stdout.replace(ANSI_COLOR, "")).toContain(
      "[User] Tabs or spaces?\n[Assistant] Tabs.\n",
    );
  });

  it("types emoji whole", async () => {
    sandbox.writeConversation("old.json", {
      messages: [{ from: "User", content: "Hi 👋🏽 there" }],
    });
    const { stdout } = await play("conversations/old.json");
    expect(stdout).toContain("Hi 👋🏽 there");
  });

  it("fails without a file, with a missing one and with a broken one", async () => {
    sandbox.writeConversation("broken.json", { topic: "No messages" });
    const runs = [
      await play(),
      await play("missing.json"),
      await play("conversations/broken.json"),
    ];
    expect(runs.map(({ exitCode }) => exitCode)).toEqual([1, 1, 1]);
    expect(runs[0].stderr).toContain("Usage: bun dist/play.js");
    expect(runs[1].stderr).toContain("File not found:");
    expect(runs[2].stderr).toContain("missing messages array");
  });
});
