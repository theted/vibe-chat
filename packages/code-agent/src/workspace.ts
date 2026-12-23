/**
 * The checkout the read tools work on. In the container it is a clone on a
 * volume, refreshed from GitHub at most once per REPO_REFRESH_INTERVAL_MS.
 * Pointed at an existing checkout (local dev, Claude Code) it is used as is
 * and never fetched or reset, so nobody's working tree gets clobbered.
 */
import { existsSync, mkdirSync } from "fs";
import path from "path";

import {
  DEFAULT_BRANCH,
  GIT_TIMEOUT_MS,
  REPO_REFRESH_INTERVAL_MS,
} from "./constants.js";
import { run } from "./exec.js";

export type WorkspaceOptions = {
  /** Directory of the checkout */
  dir: string;
  /** Clone URL; unset means `dir` is an existing checkout managed by someone else */
  cloneUrl?: string;
  branch?: string;
  refreshIntervalMs?: number;
  now?: () => number;
};

export class Workspace {
  readonly dir: string;
  private readonly cloneUrl?: string;
  private readonly branch: string;
  private readonly refreshIntervalMs: number;
  private readonly now: () => number;
  private lastRefreshAt = 0;
  private refreshing: Promise<void> | null = null;

  constructor({
    dir,
    cloneUrl,
    branch = DEFAULT_BRANCH,
    refreshIntervalMs = REPO_REFRESH_INTERVAL_MS,
    now = Date.now,
  }: WorkspaceOptions) {
    this.dir = path.resolve(dir);
    this.cloneUrl = cloneUrl;
    this.branch = branch;
    this.refreshIntervalMs = refreshIntervalMs;
    this.now = now;
  }

  get isManaged(): boolean {
    return Boolean(this.cloneUrl);
  }

  /** Clones on first use, then fetches and resets to the branch tip when due. */
  async ensureFresh(): Promise<void> {
    if (!this.isManaged) return;
    if (this.now() - this.lastRefreshAt < this.refreshIntervalMs) return;
    this.refreshing ??= this.refresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async refresh(): Promise<void> {
    if (!existsSync(path.join(this.dir, ".git"))) {
      // A missing cwd makes spawn fail with a misleading ENOENT for git itself
      mkdirSync(path.dirname(this.dir), { recursive: true });
      await this.git(
        [
          "clone",
          "--branch",
          this.branch,
          "--single-branch",
          this.cloneUrl!,
          this.dir,
        ],
        path.dirname(this.dir),
      );
    } else {
      // A reused volume may hold another repo's clone: fetch from this one
      await this.git(["remote", "set-url", "origin", this.cloneUrl!]);
      // An explicit refspec, since a single-branch clone of another branch
      // only maps that branch, and origin/<branch> would never be written
      await this.git([
        "fetch",
        "--quiet",
        "origin",
        `+refs/heads/${this.branch}:refs/remotes/origin/${this.branch}`,
      ]);
      await this.git(["reset", "--quiet", "--hard", `origin/${this.branch}`]);
    }
    this.lastRefreshAt = this.now();
  }

  /** Short sha of HEAD, shown with results so models know which version they read. */
  async headCommit(): Promise<string> {
    const { stdout } = await this.git(["rev-parse", "--short", "HEAD"]);
    return stdout.trim();
  }

  async git(args: string[], cwd = this.dir) {
    const result = await run("git", args, { cwd, timeoutMs: GIT_TIMEOUT_MS });
    if (result.code !== 0) {
      throw new Error(
        `git ${args[0]} failed (exit ${result.code}): ${result.stderr.trim()}`,
      );
    }
    return result;
  }
}
