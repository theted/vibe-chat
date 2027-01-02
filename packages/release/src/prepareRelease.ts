/** Works out what the next release is: its version and its changelog. */

import {
  entriesFromCommits,
  entriesFromSummary,
  hasFeature,
  renderChangelog,
} from "./changelog.js";
import type { ChangelogEntry } from "./changelog.js";
import type { Commit } from "./commits.js";
import type { SummaryEntry } from "./summary.js";
import { nextVersion } from "./version.js";
import type { BumpMode } from "./version.js";

export type Release = {
  version: string;
  /** Null when nothing changed: `version` is then the current one. */
  notes: string | null;
};

type Summarize = (commits: readonly Commit[]) => Promise<SummaryEntry[]>;

const writeEntries = async (
  commits: readonly Commit[],
  summarize: Summarize | null,
): Promise<ChangelogEntry[]> => {
  if (!summarize) {
    console.warn("No Anthropic API key: listing the plain commit subjects.");
    return entriesFromCommits(commits);
  }
  try {
    return entriesFromSummary(await summarize(commits), commits);
  } catch (error) {
    // A changelog is not worth holding back a deploy for
    console.warn("Summary failed: listing the plain commit subjects.", error);
    return entriesFromCommits(commits);
  }
};

/**
 * @param summarize The Claude call, or null to list plain commit subjects,
 *   which is also what happens when it fails.
 */
export const prepareRelease = async ({
  commits,
  previousVersion,
  mode,
  repoUrl,
  summarize,
}: {
  commits: readonly Commit[];
  previousVersion: string;
  mode: BumpMode;
  repoUrl: string;
  summarize: Summarize | null;
}): Promise<Release> => {
  if (commits.length === 0) return { version: previousVersion, notes: null };

  const entries = await writeEntries(commits, summarize);
  const version = nextVersion(previousVersion, {
    mode,
    hasFeature: hasFeature(entries),
  });
  return {
    version,
    notes: renderChangelog(entries, { repoUrl, previousVersion, version }),
  };
};
