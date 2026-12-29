/**
 * Shared by the GitHub issue tools. Every rule that matters - which rooms may
 * file, how many issues and comments, which issues take comments, what
 * context goes in - is enforced in the tools' code, whatever the model was
 * talked into by the conversation.
 */

import type {
  CreatedIssue,
  GitHubIssuesClient,
  PostedComment,
} from "../github/githubIssues.js";
import type { IssueOrigin } from "../github/issueFormat.js";
import type { IssueLimiter } from "../github/issueLimiter.js";

/** Lives as long as the server: the limits are shared across rooms. */
export type IssueServices = {
  client: GitHubIssuesClient;
  limiter: IssueLimiter;
  /** Separate caps for comments */
  commentLimiter: IssueLimiter;
};

/** One question's view of the issue tools. */
export type IssueToolContext = IssueServices & {
  /** Null when this question may not file issues or comment (a private room) */
  origin: Omit<IssueOrigin, "filedAt"> | null;
  /** Issues filed while answering this question */
  filed: CreatedIssue[];
  /** Comments posted while answering this question */
  commented: PostedComment[];
};

const MINUTE_MS = 60_000;

export const PRIVATE_ROOM_REFUSAL =
  "GitHub issues can only be filed or commented on from the main room, where the conversation is already public. Suggest asking there instead.";

/** Why the limiter blocks right now, worded for the model, or null if it doesn't. */
export const describeLimit = (
  limiter: IssueLimiter,
  what: string,
): string | null => {
  const block = limiter.check();
  if (!block) return null;
  const minutes = Math.ceil(block.retryAfterMs / MINUTE_MS);
  const hours = block.limit.windowMs / MINUTE_MS / 60;
  return `The ${what} limit is reached (${block.limit.maxCount} per ${hours} h). Don't retry: tell the room it's paused for about ${minutes} minutes.`;
};
