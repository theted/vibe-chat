import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { CliSandbox, readTurns } from "../helpers/runCli.js";
import {
  CLAUDE,
  GPT,
  GROUP_CHAT,
  NAMELESS_CONVERSATION,
  NAMED_CONVERSATION,
} from "../helpers/savedConversations.js";

let sandbox: CliSandbox;
beforeEach(() => {
  sandbox = new CliSandbox();
});
afterEach(() => sandbox.remove());

const contents = (messages: Array<{ content: string }>): string[] =>
  messages.map(({ content }) => content);

describe("continue", () => {
  it("picks a saved conversation up where it stopped", async () => {
    sandbox.writeConversation("old.json", NAMED_CONVERSATION);
    const { stdout, calls, saved } = await sandbox.run([
      "continue",
      "old.json",
      "2",
    ]);

    expect(stdout).toContain(
      [
        "Continuing in conversation mode with 2 participant(s).",
        `Loaded participant 1: ${GPT}`,
        `Loaded participant 2: ${CLAUDE}`,
        "Loaded 3 previous turns. Continuing for 2 more.",
        `[${CLAUDE}]: Reply 1.`,
        `[${GPT}]: Reply 2.`,
        "Conversation reached maximum turns (5)",
        "",
        "Updated Conversation Summary:",
        "[user]: Tabs or spaces?",
      ].join("\n"),
    );
    expect(readTurns(calls[0].messages)).toEqual([
      "user: [#1 User (human)] Tabs or spaces?",
      `user: [#2 ${GPT}] Tabs.`,
      "assistant: Spaces.",
      `user: [#4 ${GPT}] Why?`,
    ]);
    expect(saved[0].messages).toMatchObject([
      { role: "user", content: "Tabs or spaces?" },
      { role: "assistant", content: "Tabs." },
      { role: "assistant", content: "Spaces." },
      { role: "assistant", content: "Why?" },
      { role: "assistant", content: "Reply 1." },
      { role: "assistant", content: "Reply 2." },
    ]);
    expect(saved[0].topic).toBe("Tabs or spaces?");
    expect(saved[0].metadata).toEqual({
      ...NAMED_CONVERSATION.metadata,
      continuedFrom: expect.stringMatching(/conversations\/old\.json$/),
      continuedAt: expect.any(String),
      additionalTurns: 2,
      totalTurns: 5,
    });
  });

  it("can continue what it saved itself", async () => {
    sandbox.writeConversation("old.json", NAMED_CONVERSATION);
    const first = await sandbox.run(["continue", "old.json", "1"]);
    expect(first.saved[0].messages.map(({ from }) => from)).toEqual([
      "User",
      GPT,
      CLAUDE,
      GPT,
      CLAUDE,
    ]);
    expect(first.saved[0].messages[0].timestamp).toBe(
      Date.parse("2025-09-10T17:44:19.366Z"),
    );

    sandbox.writeConversation("new.json", first.saved[0]);
    const second = await sandbox.run(["continue", "new.json", "1"]);
    expect(second.stderr).not.toContain("could not match participant");
    expect(second.stdout).toContain("Loaded 4 previous turns.");
    expect(second.calls.map(({ model }) => model)).toEqual(["gpt-4o"]);
    expect(second.saved[0].messages).toHaveLength(6);
  });

  it("still loads files without names, keeping replies as replies", async () => {
    sandbox.writeConversation("old.json", NAMELESS_CONVERSATION);
    const { stderr, calls, saved } = await sandbox.run([
      "continue",
      "old.json",
      "1",
    ]);
    expect(stderr).toContain('could not match participant for "Assistant"');
    expect(readTurns(calls[0].messages)).toEqual([
      "user: [#1 User (human)] Tabs or spaces?",
      "user: [#2 Assistant] Tabs.",
      "user: [#3 Assistant] Spaces.",
      "user: [#4 Assistant] Why?",
    ]);
    expect(saved[0].messages.map(({ role }) => role)).toEqual([
      "user",
      "assistant",
      "assistant",
      "assistant",
      "assistant",
    ]);
  });

  it("loads a message with an unreadable time", async () => {
    sandbox.writeConversation("old.json", {
      ...NAMED_CONVERSATION,
      messages: NAMED_CONVERSATION.messages.map((message) => ({
        ...message,
        timestamp: "yesterday",
      })),
    });
    const { saved } = await sandbox.run(["continue", "old.json", "1"]);
    expect(saved[0].messages[0].timestamp).toBeNumber();
  });

  it("finds the file by path as well", async () => {
    sandbox.writeConversation("old.json", NAMED_CONVERSATION, "elsewhere");
    const { calls } = await sandbox.run([
      "continue",
      "elsewhere/old.json",
      "1",
    ]);
    expect(calls).toHaveLength(1);
  });

  it("puts the topic back when the file holds no user message", async () => {
    sandbox.writeConversation("old.json", {
      ...NAMED_CONVERSATION,
      messages: NAMED_CONVERSATION.messages.slice(1),
    });
    const { calls } = await sandbox.run(["continue", "old.json", "1"]);
    expect(readTurns(calls[0].messages)[0]).toBe(
      "user: [#1 User (human)] Tabs or spaces?",
    );
    // Dated like the replies it opened, not as if it was said just now
    expect(calls[0].messages[1].content).toStartWith(
      "[#1 User (human), 2025-09-10 17:44]",
    );
  });

  it("uses the participants given on the command line instead", async () => {
    sandbox.writeConversation("old.json", {
      ...NAMED_CONVERSATION,
      metadata: undefined,
    });
    const { calls } = await sandbox.run([
      "continue",
      "old.json",
      "openai:GPT4O",
      "anthropic:CLAUDE_OPUS_5_6",
      "1",
    ]);
    expect(calls.map(({ model }) => model)).toEqual(["claude-opus-5-6"]);
  });

  it("continues a group chat", async () => {
    sandbox.writeConversation("group.json", GROUP_CHAT);
    const { stdout, calls, saved } = await sandbox.run([
      "continue",
      "group.json",
      "1",
    ]);
    expect(stdout).toContain(
      "[Prompt]: Tabs or spaces? (continuing conversation with 3 prior responses)",
    );
    const isGpt = calls[0].model === "gpt-4o";
    expect(readTurns(calls[0].messages)).toEqual([
      "user: [#1 User (human)] Tabs or spaces?",
      isGpt ? "assistant: Tabs." : `user: [#2 ${GPT}] Tabs.`,
      isGpt ? `user: [#3 ${CLAUDE}] Spaces.` : "assistant: Spaces.",
      isGpt ? "assistant: Why?" : `user: [#4 ${GPT}] Why?`,
    ]);
    expect(contents(saved[0].messages)).toEqual([
      "Tabs.",
      "Spaces.",
      "Why?",
      "Reply 1.",
    ]);
    expect(saved[0].metadata).toMatchObject({
      mode: "singlePrompt",
      maxTurns: 1,
      additionalTurns: 1,
      turnsRecorded: 4,
      continuedFrom: expect.stringMatching(/group\.json$/),
    });
  });

  it("keeps a group chat's failed calls from the models", async () => {
    const { messages } = GROUP_CHAT;
    sandbox.writeConversation("group.json", {
      ...GROUP_CHAT,
      messages: [{ ...messages[0], content: "Error: overloaded" }, messages[1]],
    });
    const { calls, saved } = await sandbox.run(["continue", "group.json", "1"]);

    expect(calls[0].messages.map(({ content }) => content).join()).not.toMatch(
      "overloaded",
    );
    expect(contents(saved[0].messages)).toEqual([
      "Error: overloaded",
      "Spaces.",
      "Reply 1.",
    ]);
  });

  it.each([
    ["a missing file", undefined, "Conversation file not found"],
    [
      "a file without participants",
      { ...NAMED_CONVERSATION, metadata: {} },
      "Unable to determine participants",
    ],
    [
      "a file without messages",
      { ...NAMED_CONVERSATION, messages: [] },
      "contains no messages to continue",
    ],
  ])("reports %s", async (_case, conversation, message) => {
    if (conversation) sandbox.writeConversation("old.json", conversation);
    const { stderr, calls } = await sandbox.run(["continue", "old.json"]);
    expect(stderr).toContain("Error continuing conversation: ");
    expect(stderr).toContain(message);
    expect(calls).toEqual([]);
  });

  it("explains itself without a file", async () => {
    const { stderr, calls } = await sandbox.run(["continue"]);
    expect(stderr).toContain("bun run cli continue <conversation-file>");
    expect(calls).toEqual([]);
  });
});
