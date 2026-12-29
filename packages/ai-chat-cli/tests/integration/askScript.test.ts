import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CliSandbox } from "../helpers/runCli.js";

// Nothing listens here, so no question ever reaches a paid API
const DEAD_CHROMA_URL = "http://127.0.0.1:1";

let sandbox: CliSandbox;
beforeEach(() => {
  sandbox = new CliSandbox();
});
afterEach(() => sandbox.remove());

const ask = (...args: string[]) =>
  sandbox.run(args, {
    entry: "scripts/run-mcp-chat.ts",
    env: {
      CHROMA_URL: DEAD_CHROMA_URL,
      ANTHROPIC_API_KEY: "fake",
      OPENAI_API_KEY: "fake",
    },
  });

describe("run-mcp-chat", () => {
  it("wants a question", async () => {
    const { stderr, exitCode } = await ask("--raw");
    expect(stderr).toContain("run-mcp-chat: A question is required.");
    expect(exitCode).toBe(1);
  });

  it.each([
    ["an argument", ["How are messages styled?"]],
    ["a flag", ["--question", "How are messages styled?", "--raw"]],
  ])("takes the question as %s", async (_form, args) => {
    const { stderr, exitCode } = await ask(...args);
    expect(stderr).toContain(`could not reach Chroma at ${DEAD_CHROMA_URL}`);
    expect(exitCode).toBe(1);
  });
});
