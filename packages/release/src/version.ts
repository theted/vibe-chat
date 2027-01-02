/** Release versions: git tags of the form v1.2.3. */

export const BUMP_MODES = ["auto", "major"] as const;
export type BumpMode = (typeof BUMP_MODES)[number];

const VERSION_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

/** The first tag that is a release version. Expects the newest first. */
export const findReleaseTag = (tags: readonly string[]): string | undefined =>
  tags.find((tag) => VERSION_TAG.test(tag));

/**
 * The version after `current`: a feature bumps the minor number, anything
 * else the patch number, and `major` is only ever asked for by hand.
 */
export const nextVersion = (
  current: string,
  { mode, hasFeature }: { mode: BumpMode; hasFeature: boolean },
): string => {
  const match = VERSION_TAG.exec(current);
  if (!match) {
    throw new Error(`"${current}" is not a release version like v1.2.3.`);
  }
  const [major, minor, patch] = match.slice(1).map(Number);
  if (mode === "major") return `v${major + 1}.0.0`;
  return hasFeature
    ? `v${major}.${minor + 1}.0`
    : `v${major}.${minor}.${patch + 1}`;
};
