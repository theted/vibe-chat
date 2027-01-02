/**
 * Prepares the release of HEAD and prints it. In GitHub Actions it also sets
 * the step outputs `version` and `has_changes`.
 *
 *   bun run release:preview                                    # since the last release
 *   bun run release:preview --from <ref> --to <ref>            # any range, as if after v1.0.0
 *   bun run release:preview --notes-file <path>                # also write the notes to a file
 *
 * Env: ANTHROPIC_API_KEY (optional), BUMP (auto | major), GITHUB_REPOSITORY.
 */

import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { GIT_LOG_FORMAT, parseGitLog } from "./commits.js";
import { prepareRelease } from "./prepareRelease.js";
import type { Release } from "./prepareRelease.js";
import { summarizeCommits } from "./summary.js";
import { BUMP_MODES, findReleaseTag } from "./version.js";
import type { BumpMode } from "./version.js";

const DEFAULT_REPOSITORY = "theted/vibe-chat";
const PREVIEW_VERSION = "v1.0.0";
const GIT_MAX_BUFFER_BYTES = 64 * 1024 * 1024;

const git = (...args: string[]): string =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: GIT_MAX_BUFFER_BYTES,
  });

const readBumpMode = (): BumpMode => {
  const raw = process.env.BUMP || "auto";
  const mode = BUMP_MODES.find((candidate) => candidate === raw);
  if (!mode) {
    throw new Error(`BUMP is "${raw}". Use one of: ${BUMP_MODES.join(", ")}.`);
  }
  return mode;
};

const readLastRelease = (ref: string): string => {
  const tags = git("tag", "--merged", ref, "--sort=-v:refname").split("\n");
  const tag = findReleaseTag(tags);
  if (!tag) {
    throw new Error(
      "No release tag found. Tag the commit that is live now as v1.0.0, and check out with full history (fetch-depth: 0).",
    );
  }
  return tag;
};

const writeStepOutputs = (file: string, { version, notes }: Release): void => {
  appendFileSync(file, `version=${version}\nhas_changes=${notes !== null}\n`);
};

const { values: args } = parseArgs({
  options: {
    from: { type: "string" },
    to: { type: "string", default: "HEAD" },
    "notes-file": { type: "string" },
  },
});

const previousVersion = args.from ? PREVIEW_VERSION : readLastRelease(args.to);
const range = `${args.from ?? previousVersion}..${args.to}`;
const commits = parseGitLog(git("log", "--no-merges", GIT_LOG_FORMAT, range));
const apiKey = process.env.ANTHROPIC_API_KEY;

const release = await prepareRelease({
  commits,
  previousVersion,
  mode: readBumpMode(),
  repoUrl: `https://github.com/${process.env.GITHUB_REPOSITORY || DEFAULT_REPOSITORY}`,
  summarize: apiKey ? (list) => summarizeCommits(list, apiKey) : null,
});

console.info(
  `${previousVersion} -> ${release.version}, ${commits.length} commits\n`,
);
console.info(release.notes ?? "Nothing changed since the last release.");

if (args["notes-file"]) {
  writeFileSync(args["notes-file"], release.notes ?? "");
}
if (process.env.GITHUB_OUTPUT) {
  writeStepOutputs(process.env.GITHUB_OUTPUT, release);
}
