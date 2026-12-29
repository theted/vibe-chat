import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CliSandbox, readTurns } from "../helpers/runCli.js";

const GPT_4O = "OpenAI (gpt-4o)";
const CLAUDE = "Anthropic (claude-opus-5-6)";
const PAIR = ["openai:GPT4O", "anthropic:CLAUDE_OPUS_5_6"];

let sandbox: CliSandbox;
beforeEach(() => {
  sandbox = new CliSandbox();
});
afterEach(() => sandbox.remove());

describe("a conversation between two models", () => {
  it("takes turns, prints each reply and saves the result", async () => {
    const { stdout, exitCode, calls, saved } = await sandbox.run(
      [...PAIR, "Tabs or spaces?", "3"],
      { replies: ["Tabs.", "Spaces.", "Bye."] },
    );

    expect(exitCode).toBe(0);
    expect(stdout.split("\n").slice(0, 13)).toEqual([
      "Starting AI conversation...",
      'Topic: "Tabs or spaces?"',
      "Participants: openai:GPT4O, anthropic:CLAUDE_OPUS_5_6",
      "Max turns: 3",
      `Added participant 1: ${GPT_4O}`,
      `Added participant 2: ${CLAUDE}`,
      "Starting conversation...",
      `Participants: ${GPT_4O}, ${CLAUDE}`,
      "[User]: Tabs or spaces?",
      `[${GPT_4O}]: Tabs.`,
      `[${CLAUDE}]: Spaces.`,
      `[${GPT_4O}]: Bye.`,
      "Conversation reached maximum turns (3)",
    ]);
    expect(stdout).toContain(
      "Conversation Summary:\n[user]: Tabs or spaces?\n\n[assistant]: Tabs.\n\n[assistant]: Spaces.\n\n[assistant]: Bye.\nConversation saved to ",
    );
    expect(calls.map(({ model }) => model)).toEqual([
      "gpt-4o",
      "claude-opus-5-6",
      "gpt-4o",
    ]);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      topic: "Tabs or spaces?",
      timestamp: expect.any(String),
      messages: [
        { role: "user", content: "Tabs or spaces?" },
        { role: "assistant", content: "Tabs." },
        { role: "assistant", content: "Spaces." },
        { role: "assistant", content: "Bye." },
      ],
    });
    expect(saved[0].metadata).toEqual({
      mode: "conversation",
      participants: [
        {
          providerKey: "OPENAI",
          providerAlias: "openai",
          providerName: "OpenAI",
          modelKey: "GPT4O",
          modelId: "gpt-4o",
        },
        {
          providerKey: "ANTHROPIC",
          providerAlias: "anthropic",
          providerName: "Anthropic",
          modelKey: "CLAUDE_OPUS_5_6",
          modelId: "claude-opus-5-6",
        },
      ],
      maxTurns: 3,
    });
  });

  it("prompts each model with who else is there and which turn it is", async () => {
    const { calls } = await sandbox.run([...PAIR, "Tabs or spaces?", "4"]);

    const [first, second, , last] = calls.map(({ messages }) => messages);
    expect(first[0].role).toBe("system");
    expect(first[0].content).toStartWith(`You are ${GPT_4O} (`);
    expect(first[0].content).toContain("haven't posted yet");
    expect(first[0].content).toContain("(@openaigpt4o)");
    expect(first[0].content).toContain(`${CLAUDE} (@anthropicclaudeopus56)`);
    expect(first[0].content).not.toContain("@Chat");
    expect(first[0].content).toContain(
      `- This is turn #1 of 4\n- Other participants: ${CLAUDE}`,
    );
    expect(first[0].content).not.toContain("DIRECTLY RESPOND");
    expect(second[0].content).toContain("Active in this conversation:");
    expect(second[0].content).toContain("DIRECTLY RESPOND");
    expect(last[0].content).toContain("turn #4 of 4 (FINAL TURN)");
    expect(last[0].content).toContain("Say goodbye naturally");
    // Only its own reply is an assistant turn; the others' carry their names
    expect(readTurns(last)).toEqual([
      "user: [#1 User (human)] Tabs or spaces?",
      `user: [#2 ${GPT_4O}] Reply 1.`,
      "assistant: Reply 2.",
      `user: [#4 ${GPT_4O}] Reply 3.`,
    ]);
    expect(last.at(-1)?.content).toContain("no [Name] label");
  });

  it("drops the label and quote marker a model copies from the transcript", async () => {
    const { saved } = await sandbox.run([...PAIR, "Tabs or spaces?", "2"], {
      replies: [`[#2 ${GPT_4O}, 20:03] Tabs.`, "[reply #2] Spaces."],
    });
    expect(saved[0].messages.map(({ content }) => content)).toEqual([
      "Tabs or spaces?",
      "Tabs.",
      "Spaces.",
    ]);
  });

  it("lets a model talk to itself", async () => {
    const { stdout, calls } = await sandbox.run([
      "openai:GPT4O",
      "openai:GPT4O",
      "Hi",
      "2",
    ]);
    expect(stdout).toContain(`Participants: ${GPT_4O}, ${GPT_4O}`);
    expect(calls).toHaveLength(2);
    expect(calls[1].messages[0].content).toContain("DIRECTLY RESPOND");
  });

  it("skips an empty reply but counts the turn", async () => {
    const { stdout, calls, saved } = await sandbox.run([...PAIR, "Hi", "2"], {
      replies: ["  ", "Hello."],
    });
    expect(stdout).toContain(
      `Participant ${GPT_4O} provided empty response, skipping turn`,
    );
    expect(calls).toHaveLength(2);
    expect(saved[0].messages.map(({ content }) => content)).toEqual([
      "Hi",
      "Hello.",
    ]);
  });

  it("stops at a failed call and still saves what was said", async () => {
    const { stdout, stderr, calls, saved } = await sandbox.run(
      [...PAIR, "Hi", "5"],
      { replies: ["Hello.", "throw:overloaded"] },
    );
    expect(stderr).toContain("Error in conversation: overloaded");
    expect(stdout).not.toContain("reached maximum turns");
    expect(calls).toHaveLength(2);
    expect(saved[0].messages).toHaveLength(2);
  });

  it("cuts replies off at 1000 characters", async () => {
    const { saved } = await sandbox.run([...PAIR, "Hi", "1"], {
      replies: ["a".repeat(1500)],
    });
    expect(saved[0].messages[1].content).toBe(`${"a".repeat(1000)}...`);
  });

  it("stops when the conversation has run too long", async () => {
    const { stdout, calls } = await sandbox.run([...PAIR, "Hi", "50"], {
      env: { CONVERSATION_TIMEOUT_MS: "1" },
    });
    expect(stdout).toContain("Conversation timed out");
    expect(calls.length).toBeLessThan(50);
  });

  it("hands a message that mentions @Chat to the assistant script", async () => {
    // Nothing listens on this port, so the script stops before any paid call
    const env = {
      CHROMA_URL: "http://127.0.0.1:1",
      ANTHROPIC_API_KEY: "fake",
      OPENAI_API_KEY: "fake",
    };
    const { stdout, calls, saved } = await sandbox.run(
      [...PAIR, "@Chat, where are the prompts?", "1"],
      { env },
    );
    expect(stdout).toContain(
      "[Chat]: @Chat: I could not retrieve code details right now (MCP embedding lookup failed: could not reach Chroma",
    );
    expect(readTurns(calls[0].messages)).toEqual([
      "user: [#1 User (human)] @Chat, where are the prompts?",
      expect.stringContaining("user: [#2 Chat] @Chat: I could not retrieve"),
    ]);
    expect(saved[0].messages.map(({ from }) => from)).toEqual([
      "User",
      "Chat",
      GPT_4O,
    ]);
  });

  it("doesn't take an e-mail address for a mention", async () => {
    const { stdout, stderr } = await sandbox.run([
      ...PAIR,
      "Mail bob@chat.io about it",
      "1",
    ]);
    expect(stdout).not.toContain("[Chat]");
    expect(stderr).toBe("");
  });

  it("goes on, and ends, when Redis can't be reached", async () => {
    const { stderr, exitCode, saved } = await sandbox.run(
      [...PAIR, "Hi", "1"],
      {
        env: { REDIS_URL: "redis://127.0.0.1:1" },
      },
    );
    expect(stderr).toContain("Redis stats tracker disabled");
    expect(exitCode).toBe(0);
    expect(saved).toHaveLength(1);
  });

  it("points at the .env file when an API key is missing", async () => {
    const { stdout, stderr, calls } = await sandbox.run([...PAIR, "Hi"], {
      env: { FAKE_AI_MISSING_KEY: "ANTHROPIC_API_KEY" },
    });
    expect(stderr).toContain("ANTHROPIC_API_KEY environment variable");
    expect(stdout).toContain("set up your .env file");
    expect(calls).toEqual([]);
  });

  it.each([
    ["nope:MODEL", "Unsupported provider: nope"],
    ["openai:NOPE", "Model NOPE not found for provider OpenAI"],
  ])("reports %s without calling anyone", async (participant, message) => {
    const { stderr, calls, saved } = await sandbox.run([
      participant,
      "anthropic",
      "Hi",
    ]);
    expect(stderr).toContain(`Error: ${message}`);
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
});

describe("a group chat", () => {
  it("never picks the same model twice in a row", async () => {
    const { stdout, calls, saved } = await sandbox.run([
      ...PAIR,
      "gemini",
      "Be sarcastic about love",
      "8",
    ]);
    expect(stdout).toStartWith(
      'Getting responses from multiple AI services...\nPrompt: "Be sarcastic about love"\nModels: openai:GPT4O, anthropic:CLAUDE_OPUS_5_6, gemini\n[Prompt]: Be sarcastic about love\n',
    );
    expect(calls).toHaveLength(8);
    calls.slice(1).forEach(({ model }, index) => {
      expect(model).not.toBe(calls[index].model);
    });
    expect(calls[0].messages[0].content).toContain("greet the group once");
    expect(calls[7].messages[0].content).toContain("The chat is underway");
    expect(saved[0].metadata).toMatchObject({
      mode: "singlePrompt",
      maxTurns: 8,
      turnsRecorded: 8,
    });
  });

  it("shows each model who said what", async () => {
    // Two models never take two turns in a row, so the third call is the
    // first speaker's again
    const { calls } = await sandbox.run([
      "--participant",
      PAIR[0],
      "--participant",
      PAIR[1],
      "--topic",
      "Hi",
      "--maxTurns",
      "3",
      "--singlePromptMode",
    ]);
    const other = calls[1].model === "gpt-4o" ? GPT_4O : CLAUDE;
    expect(readTurns(calls[2].messages)).toEqual([
      "user: [#1 User (human)] Hi",
      "assistant: Reply 1.",
      `user: [#3 ${other}] Reply 2.`,
    ]);
  });

  it("records a failed call and goes on", async () => {
    const { stdout, stderr, calls, saved } = await sandbox.run(
      ["openai:GPT4O", "Hi", "2"],
      { replies: ["throw:overloaded", "Hello."] },
    );
    expect(stderr).toContain("Error with OpenAI: overloaded");
    expect(stdout).toContain(
      "Group Chat Summary:\n[assistant]: Error: overloaded\n\n[assistant]: Hello.",
    );
    // The error isn't part of what the next model reads
    expect(readTurns(calls[1].messages)).toEqual([
      "user: [#1 User (human)] Hi",
    ]);
    expect(saved[0].messages).toMatchObject([
      { role: "assistant", content: "Error: overloaded" },
      { role: "assistant", content: "Hello." },
    ]);
  });
});
