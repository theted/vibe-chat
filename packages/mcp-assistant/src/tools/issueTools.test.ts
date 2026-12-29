import { describe, expect, test } from "bun:test";

import type { GitHubIssuesClient, IssueDetails } from "../github/githubIssues";
import { ISSUE_COMMENT_LIMITS, ISSUE_CREATE_LIMITS } from "../github/constants";
import { IssueLimiter } from "../github/issueLimiter";
import { addIssueCommentTool } from "./addIssueComment";
import { createIssueTool, readIssueSpec } from "./createIssue";
import type { IssueToolContext } from "./issueToolContext";

const HOUR_MS = 3_600_000;

const runCreateIssue = (toolInput: unknown, context: IssueToolContext) =>
  createIssueTool(context).run(toolInput);
const runAddIssueComment = (toolInput: unknown, context: IssueToolContext) =>
  addIssueCommentTool(context).run(toolInput);

const input = {
  kind: "feature",
  title: "Let people mute a model",
  summary: "Mute one model.",
  motivation: "",
  proposal: "A toggle.",
  acceptance_criteria: ["Muted models stay quiet"],
  open_questions: [],
};

const chatIssue: IssueDetails = {
  number: 42,
  title: "Let people mute a model",
  state: "open",
  labels: ["from-chat", "enhancement"],
  isPullRequest: false,
  url: "https://github.com/theted/vibe-chat/issues/42",
};

const makeContext = (
  overrides: Partial<IssueToolContext> = {},
  existing: IssueDetails = chatIssue,
) => {
  const created: { title: string; body: string; labels: string[] }[] = [];
  const comments: { issueNumber: number; body: string }[] = [];
  const client = {
    repo: "theted/vibe-chat",
    get: async () => existing,
    comment: async (issueNumber: number, body: string) => {
      comments.push({ issueNumber, body });
      return {
        issueNumber,
        url: `https://github.com/theted/vibe-chat/issues/${issueNumber}#issuecomment-1`,
      };
    },
    create: async (issue: (typeof created)[number]) => {
      created.push(issue);
      return {
        number: 42,
        title: issue.title,
        url: "https://github.com/theted/vibe-chat/issues/42",
      };
    },
  } as unknown as GitHubIssuesClient;
  const context: IssueToolContext = {
    client,
    limiter: new IssueLimiter(ISSUE_CREATE_LIMITS),
    commentLimiter: new IssueLimiter(ISSUE_COMMENT_LIMITS),
    origin: {
      requestedBy: "ada",
      requesterType: "human",
      roomId: "default",
      model: "m",
      transcript: [],
    },
    filed: [],
    commented: [],
    ...overrides,
  };
  return { context, created, comments };
};

describe("hourly limits across questions", () => {
  const lastSlot = () => new IssueLimiter([{ windowMs: HOUR_MS, maxCount: 1 }]);

  test("two questions filing at once can't overshoot", async () => {
    const limiter = lastSlot();
    const first = makeContext({ limiter });
    const second = makeContext({ limiter });

    const results = await Promise.all([
      runCreateIssue(input, first.context),
      runCreateIssue(input, second.context),
    ]);

    expect(results.map(({ isError }) => isError)).toEqual([false, true]);
    expect(first.created.length + second.created.length).toBe(1);
  });

  test("two questions commenting at once can't overshoot", async () => {
    const commentLimiter = lastSlot();
    const first = makeContext({ commentLimiter });
    const second = makeContext({ commentLimiter });
    const comment = { issue_number: 42, comment: "More detail." };

    await Promise.all([
      runAddIssueComment(comment, first.context),
      runAddIssueComment(comment, second.context),
    ]);

    expect(first.comments.length + second.comments.length).toBe(1);
  });

  test("a refused comment gives its slot back", async () => {
    const commentLimiter = lastSlot();
    const { context } = makeContext(
      { commentLimiter },
      { ...chatIssue, state: "closed" },
    );

    await runAddIssueComment({ issue_number: 42, comment: "x" }, context);

    expect(commentLimiter.check()).toBeNull();
  });
});

describe("create_github_issue", () => {
  test("files with the app's labels and reports the link", async () => {
    const { context, created } = makeContext();

    const result = await runCreateIssue(input, context);

    expect(result).toEqual({
      content:
        "Filed #42: https://github.com/theted/vibe-chat/issues/42. Share this link in your reply.",
      isError: false,
    });
    expect(created[0].labels).toEqual(["from-chat", "enhancement"]);
    expect(created[0].body).toContain("at the request of **ada** (human)");
  });

  test("files one issue per question", async () => {
    const { context, created } = makeContext();
    await runCreateIssue(input, context);

    const second = await runCreateIssue(input, context);

    expect(second.isError).toBe(true);
    expect(second.content).toContain("already filed #42");
    expect(created).toHaveLength(1);
  });

  test("files one issue even when the model asks for two in parallel", async () => {
    const { context, created } = makeContext();
    const tool = createIssueTool(context);

    const [first, second] = await Promise.all([
      tool.run(input),
      tool.run(input),
    ]);

    expect(first.isError).toBe(false);
    expect(second.content).toContain("already filed #42");
    expect(created).toHaveLength(1);
  });

  test("a failed filing doesn't block the next one", async () => {
    const { context, created } = makeContext();
    const { create } = context.client;
    context.client.create = async () => {
      context.client.create = create;
      throw new Error("GitHub is down");
    };
    const tool = createIssueTool(context);

    const [first, second] = await Promise.allSettled([
      tool.run(input),
      tool.run(input),
    ]);

    expect(first.status).toBe("rejected");
    expect(second.status).toBe("fulfilled");
    expect(created).toHaveLength(1);
  });

  test("refuses in private rooms", async () => {
    const { context, created } = makeContext({ origin: null });
    const result = await runCreateIssue(input, context);
    expect(result.isError).toBe(true);
    expect(created).toHaveLength(0);
  });

  test("stops at the global limit and says how long to wait", async () => {
    const limiter = new IssueLimiter([{ windowMs: HOUR_MS, maxCount: 1 }]);
    limiter.record();
    const { context, created } = makeContext({ limiter });

    const result = await runCreateIssue(input, context);

    expect(result.isError).toBe(true);
    expect(result.content).toMatch(/paused for about 60 minutes/);
    expect(created).toHaveLength(0);
  });
});

describe("readIssueSpec", () => {
  test("needs a testable acceptance criterion", () => {
    expect(readIssueSpec({ ...input, acceptance_criteria: [" "] })).toContain(
      "acceptance criterion",
    );
  });

  test("only knows features and bugs", () => {
    expect(readIssueSpec({ ...input, kind: "chore" })).toContain("feature");
  });
});

describe("add_github_issue_comment", () => {
  const commentInput = { issue_number: 42, comment: "Also @grok needs it." };

  test("comments with the app's header and reports the link", async () => {
    const { context, comments } = makeContext();

    const result = await runAddIssueComment(commentInput, context);

    expect(result).toEqual({
      content:
        "Commented on #42: https://github.com/theted/vibe-chat/issues/42#issuecomment-1. Share this link in your reply.",
      isError: false,
    });
    expect(comments[0].body).toContain("at the request of **ada** (human)");
    expect(comments[0].body).toContain("Also `@grok` needs it.");
    expect(context.commented).toHaveLength(1);
  });

  test("comments once per question", async () => {
    const { context, comments } = makeContext();
    await runAddIssueComment(commentInput, context);

    const second = await runAddIssueComment(commentInput, context);

    expect(second.isError).toBe(true);
    expect(second.content).toContain("already commented on #42");
    expect(comments).toHaveLength(1);
  });

  test("refuses in private rooms", async () => {
    const { context, comments } = makeContext({ origin: null });
    const result = await runAddIssueComment(commentInput, context);
    expect(result.isError).toBe(true);
    expect(comments).toHaveLength(0);
  });

  test("comments once even when the model asks for two in parallel", async () => {
    const { context, comments } = makeContext();
    const tool = addIssueCommentTool(context);

    const [, second] = await Promise.all([
      tool.run(commentInput),
      tool.run(commentInput),
    ]);

    expect(second.content).toContain("already commented on #42");
    expect(comments).toHaveLength(1);
  });

  test("has its own limit, apart from filing", async () => {
    const commentLimiter = new IssueLimiter([
      { windowMs: HOUR_MS, maxCount: 1 },
    ]);
    commentLimiter.record();
    const { context, comments } = makeContext({ commentLimiter });

    const result = await runAddIssueComment(commentInput, context);

    expect(result.isError).toBe(true);
    expect(result.content).toContain("issue comment limit");
    expect(comments).toHaveLength(0);
    expect(context.limiter.check()).toBeNull();
  });

  test.each([
    ["a pull request", { isPullRequest: true }, "pull request"],
    ["a closed issue", { state: "closed" }, "is closed"],
    ["an issue not filed from chat", { labels: ["bug"] }, "from-chat"],
  ])("refuses %s", async (_name, changes, reason) => {
    const { context, comments } = makeContext({}, { ...chatIssue, ...changes });

    const result = await runAddIssueComment(commentInput, context);

    expect(result.isError).toBe(true);
    expect(result.content).toContain(reason);
    expect(comments).toHaveLength(0);
  });

  test("needs an issue number and some text", async () => {
    const { context } = makeContext();
    expect(
      (await runAddIssueComment({ issue_number: "42", comment: "x" }, context))
        .content,
    ).toContain("issue_number");
    expect(
      (await runAddIssueComment({ issue_number: 42, comment: " " }, context))
        .content,
    ).toContain("non-empty");
  });
});
