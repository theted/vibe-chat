import {
  FROM_CHAT_LABEL,
  MAX_COMMENTS_PER_QUESTION,
} from "../github/constants.js";
import type { IssueDetails, PostedComment } from "../github/githubIssues.js";
import { formatCommentBody } from "../github/issueFormat.js";
import {
  type AgentTool,
  defineTool,
  fail,
  readPositiveInteger,
  readString,
  succeed,
} from "./agentTool.js";
import {
  describeLimit,
  type IssueToolContext,
  oneAtATime,
  PRIVATE_ROOM_REFUSAL,
} from "./issueToolContext.js";

const definition = defineTool({
  name: "add_github_issue_comment",
  description:
    "Add a follow-up comment to an existing open issue that you filed from this chat (labelled from-chat) in Vibe Chat's own GitHub repository. " +
    "Only call this when a participant explicitly asks you to add context, a correction or new details to an existing issue - use search_github_issues to find its number first. " +
    "Prefer this over filing a duplicate when a matching from-chat issue is open. Pull requests, closed issues and issues filed by others are refused. " +
    "Write only the new information; the app adds who asked and labels it as from @Chat. " +
    "One comment per question at most; there is also a global hourly limit. Returns the comment's URL.",
  properties: {
    issue_number: {
      type: "integer",
      description: "Number of the issue to comment on, e.g. 317.",
    },
    comment: {
      type: "string",
      description:
        "The comment in Markdown: the added context or correction, drawn from the conversation. Don't paste the chat.",
    },
  },
});

/**
 * Why @Chat may not comment on this issue, or null if it may. Only open
 * issues it filed itself (labelled from-chat), so it can't pile onto
 * maintainers' issues or PRs.
 */
const commentRefusal = (issue: IssueDetails): string | null => {
  if (issue.isPullRequest) {
    return `#${issue.number} is a pull request; you can only comment on issues you filed.`;
  }
  if (issue.state !== "open") {
    return `#${issue.number} is ${issue.state}; you can only comment on open issues. Suggest filing a new one if it's still needed.`;
  }
  if (!issue.labels.includes(FROM_CHAT_LABEL)) {
    return `#${issue.number} wasn't filed from this chat (no ${FROM_CHAT_LABEL} label); you can only comment on issues you filed.`;
  }
  return null;
};

export const addIssueCommentTool = ({
  client,
  commentLimiter,
  origin,
  commented,
}: IssueToolContext): AgentTool => ({
  definition,
  run: oneAtATime(async (input) => {
    if (!origin) return fail(PRIVATE_ROOM_REFUSAL);
    if (commented.length >= MAX_COMMENTS_PER_QUESTION) {
      return fail(
        `You already commented on #${commented[0].issueNumber} for this question (${commented[0].url}). Mention that instead.`,
      );
    }

    const limitReached = describeLimit(commentLimiter, "issue comment");
    if (limitReached) return fail(limitReached);

    const issueNumber = readPositiveInteger(input, "issue_number");
    const text = readString(input, "comment");
    if (!issueNumber) return fail("`issue_number` must be a positive integer.");
    if (!text) return fail("A comment needs non-empty `comment` text.");

    // Reserved before the first await, released if nothing gets posted
    const release = commentLimiter.reserve();
    let posted: PostedComment;
    try {
      const refusal = commentRefusal(await client.get(issueNumber));
      if (refusal) {
        release();
        return fail(refusal);
      }
      posted = await client.comment(
        issueNumber,
        formatCommentBody(text, { ...origin, filedAt: new Date() }),
      );
    } catch (error) {
      release();
      throw error;
    }
    commented.push(posted);
    console.info(
      `[ChatAgent] Commented on issue #${issueNumber} for ${origin.requesterType} "${origin.requestedBy}"`,
    );
    return succeed(
      `Commented on #${issueNumber}: ${posted.url}. Share this link in your reply.`,
    );
  }),
});
