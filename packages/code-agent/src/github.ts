/**
 * Read-only GitHub lookups for the repo: one pull request with its changed
 * files and CI checks. Works without a token on a public repo (60 requests
 * an hour); GITHUB_AGENT_TOKEN raises that.
 */
import {
  GITHUB_API_URL,
  GITHUB_API_VERSION,
  GITHUB_REQUEST_TIMEOUT_MS,
  PR_MAX_FILES_LISTED,
} from "./constants.js";

type FetchFn = typeof fetch;

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

type PullResponse = {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  merged: boolean;
  html_url: string;
  user: { login: string } | null;
  head: { ref: string; sha: string };
  base: { ref: string };
  additions: number;
  deletions: number;
  changed_files: number;
  body: string | null;
};

type PullFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
};
type CheckRuns = {
  total_count: number;
  check_runs: { name: string; status: string; conclusion: string | null }[];
};

const PR_BODY_PREVIEW_CHARS = 1_500;

const formatChecks = (checks: CheckRuns | null): string[] => {
  if (!checks) return ["- couldn't be retrieved"];
  if (checks.check_runs.length === 0) return ["- none reported"];
  const unlisted = checks.total_count - checks.check_runs.length;
  return [
    ...checks.check_runs.map(
      ({ name, status, conclusion }) => `- ${name}: ${conclusion ?? status}`,
    ),
    ...(unlisted > 0
      ? [`- [${unlisted} more not shown; list incomplete]`]
      : []),
  ];
};

const formatPullRequest = (
  pull: PullResponse,
  files: PullFile[],
  checks: CheckRuns | null,
): string => {
  const unlistedFiles = pull.changed_files - files.length;

  const state = pull.merged
    ? "merged"
    : pull.draft
      ? `${pull.state} (draft)`
      : pull.state;
  const body = (pull.body ?? "").trim();
  return [
    `#${pull.number} ${pull.title} [${state}] by ${pull.user?.login ?? "unknown"}`,
    `${pull.html_url}`,
    `${pull.head.ref} -> ${pull.base.ref}, ${pull.changed_files} files, +${pull.additions} -${pull.deletions}`,
    "",
    "Checks:",
    ...formatChecks(checks),
    "",
    "Files:",
    ...files.map(
      ({ filename, status, additions, deletions }) =>
        `- ${filename} (${status}, +${additions} -${deletions})`,
    ),
    ...(unlistedFiles > 0
      ? [`- [${unlistedFiles} more not shown; list incomplete]`]
      : []),
    ...(body
      ? [
          "",
          "Description:",
          body.length > PR_BODY_PREVIEW_CHARS
            ? `${body.slice(0, PR_BODY_PREVIEW_CHARS)}…`
            : body,
        ]
      : []),
  ].join("\n");
};

export class GitHubClient {
  constructor(
    readonly repo: string,
    private readonly token?: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      throw new Error(`Invalid GitHub repo "${repo}"; expected owner/name.`);
    }
  }

  private async get<T>(path: string): Promise<T> {
    const response = await this.fetchFn(
      `${GITHUB_API_URL}/repos/${this.repo}${path}`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": GITHUB_API_VERSION,
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        },
        signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
      },
    );
    if (response.status === 404)
      throw new GitHubError("Not found on GitHub.", 404);
    if (!response.ok) {
      throw new GitHubError(
        `GitHub answered ${response.status} for ${path}.`,
        response.status,
      );
    }
    return (await response.json()) as T;
  }

  /** PR summary, changed files and the head commit's check runs, as text. */
  async describePullRequest(number: number): Promise<string> {
    if (!Number.isInteger(number) || number <= 0) {
      throw new GitHubError(`"${number}" isn't a pull request number.`);
    }
    let pull: PullResponse;
    try {
      pull = await this.get<PullResponse>(`/pulls/${number}`);
    } catch (error) {
      if ((error as GitHubError).status === 404) {
        throw new GitHubError(
          `There is no pull request #${number} in ${this.repo}.`,
          404,
        );
      }
      throw error;
    }
    const [files, checks] = await Promise.all([
      this.get<PullFile[]>(
        `/pulls/${number}/files?per_page=${PR_MAX_FILES_LISTED}`,
      ),
      this.get<CheckRuns>(
        `/commits/${pull.head.sha}/check-runs?per_page=50`,
      ).catch(() => null),
    ]);
    return formatPullRequest(pull, files, checks);
  }
}
