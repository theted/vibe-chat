/** Source links appended to @Chat answers. */

export type VectorContext = {
  relativePath: string;
  startLine?: number | null;
  endLine?: number | null;
};

const GITHUB_BASE_URL = "https://github.com/theted/vibe-chat/blob/master";

const toSourceLine = ({
  relativePath,
  startLine,
  endLine,
}: VectorContext): string => {
  const hasRange = Boolean(startLine && endLine);
  const label = hasRange
    ? `${relativePath}:${startLine}-${endLine}`
    : relativePath;
  const fragment = startLine
    ? `#L${startLine}${hasRange ? `-L${endLine}` : ""}`
    : "";
  return `- [\`${label}\`](${GITHUB_BASE_URL}/${relativePath}${fragment})`;
};

/** Appends a Sources list, unless the answer already has one. */
export const enhanceAnswerWithLinks = (
  answer: string,
  contexts: VectorContext[] | undefined,
): string => {
  const hasSources =
    answer.includes("**Sources:**") || answer.includes("**References:**");
  if (!answer || !contexts?.length || hasSources) return answer;
  return `${answer}\n\n**Sources:**\n${contexts.map(toSourceLine).join("\n")}`;
};
