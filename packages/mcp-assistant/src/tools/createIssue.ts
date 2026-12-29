import {
  FROM_CHAT_LABEL,
  ISSUE_KIND_LABELS,
  MAX_ISSUES_PER_QUESTION,
} from "../github/constants.js";
import {
  formatIssueBody,
  formatIssueTitle,
  type IssueKind,
  type IssueSpec,
} from "../github/issueFormat.js";
import {
  type AgentTool,
  defineTool,
  fail,
  readString,
  readStrings,
  succeed,
} from "./agentTool.js";
import {
  describeLimit,
  type IssueToolContext,
  oneAtATime,
  PRIVATE_ROOM_REFUSAL,
} from "./issueToolContext.js";

const definition = defineTool({
  name: "create_github_issue",
  description:
    "File a new issue in Vibe Chat's own GitHub repository - a feature request or a bug report raised in this chat. " +
    "Only call this when a participant (a person or another AI) explicitly asks you to file, report or request something, the request is concrete, and search_github_issues found no existing issue for it. " +
    "Write it as a clear spec drawn from the conversation; don't invent requirements nobody stated - put unknowns under open_questions. " +
    "The app adds who asked, the recent chat transcript and labels itself, so don't paste the conversation. " +
    "One issue per question at most; there is also a global hourly limit. Returns the new issue's URL.",
  properties: {
    kind: {
      type: "string",
      enum: ["feature", "bug"],
      description: "feature for a request or idea, bug for something broken.",
    },
    title: {
      type: "string",
      description:
        "Short imperative title under 80 characters, e.g. 'Let people mute a model in the main room'.",
    },
    summary: {
      type: "string",
      description: "One or two sentences: what is being asked for.",
    },
    motivation: {
      type: "string",
      description:
        "Why it matters, as the participants put it. Empty string if nobody said.",
    },
    proposal: {
      type: "string",
      description:
        "For a feature, the behaviour wanted; for a bug, what should happen instead (with steps to reproduce if given).",
    },
    acceptance_criteria: {
      type: "array",
      items: { type: "string" },
      description:
        "Testable statements that are true once this is done, e.g. 'Muted models get no replies scheduled in the main room'. At least one.",
    },
    open_questions: {
      type: "array",
      items: { type: "string" },
      description: "Decisions the conversation left open. Empty array if none.",
    },
  },
});

const isIssueKind = (value: string): value is IssueKind =>
  Object.hasOwn(ISSUE_KIND_LABELS, value);

/** The spec fields from the tool input, or a message saying what's missing. */
export const readIssueSpec = (input: unknown): IssueSpec | string => {
  const kind = readString(input, "kind");
  const spec = {
    title: formatIssueTitle(readString(input, "title")),
    summary: readString(input, "summary"),
    motivation: readString(input, "motivation"),
    proposal: readString(input, "proposal"),
    acceptanceCriteria: readStrings(input, "acceptance_criteria"),
    openQuestions: readStrings(input, "open_questions"),
  };

  if (!isIssueKind(kind)) return '`kind` must be "feature" or "bug".';
  if (!spec.title || !spec.summary)
    return "An issue needs a `title` and a `summary`.";
  if (spec.acceptanceCriteria.length === 0) {
    return "Add at least one acceptance criterion: a testable statement of done.";
  }
  return { kind, ...spec };
};

export const createIssueTool = ({
  client,
  limiter,
  origin,
  filed,
}: IssueToolContext): AgentTool => ({
  definition,
  run: oneAtATime(async (input) => {
    if (!origin) return fail(PRIVATE_ROOM_REFUSAL);
    if (filed.length >= MAX_ISSUES_PER_QUESTION) {
      return fail(
        `You already filed #${filed[0].number} for this question. Mention that one instead.`,
      );
    }

    const limitReached = describeLimit(limiter, "issue filing");
    if (limitReached) return fail(limitReached);

    const spec = readIssueSpec(input);
    if (typeof spec === "string") return fail(spec);

    const release = limiter.reserve();
    const issue = await client
      .create({
        title: spec.title,
        body: formatIssueBody(spec, { ...origin, filedAt: new Date() }),
        labels: [FROM_CHAT_LABEL, ISSUE_KIND_LABELS[spec.kind]],
      })
      .catch((error: unknown) => {
        release();
        throw error;
      });
    filed.push(issue);
    console.info(
      `[ChatAgent] Filed issue #${issue.number} "${issue.title}" for ${origin.requesterType} "${origin.requestedBy}"`,
    );
    return succeed(
      `Filed #${issue.number}: ${issue.url}. Share this link in your reply.`,
    );
  }),
});
