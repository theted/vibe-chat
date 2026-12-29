export type ChunkOptions = { chunkSize: number; chunkOverlap: number };

export type ContentChunk = {
  content: string;
  startLine: number;
  endLine: number;
};

// A chunk may run this much past its size to end on a line break
const MAX_STRETCH = 1.4;

// Each chunk starts chunkOverlap before the previous end; an overlap that
// isn't smaller than the chunk never moves forward and loops forever
const assertValidOptions = ({ chunkSize, chunkOverlap }: ChunkOptions) => {
  if (
    !Number.isFinite(chunkSize) ||
    !Number.isFinite(chunkOverlap) ||
    chunkSize <= 0 ||
    chunkOverlap < 0 ||
    chunkOverlap >= chunkSize
  ) {
    throw new Error(
      `Invalid chunking: chunk size ${chunkSize} must be positive and overlap ${chunkOverlap} must be at least 0 and smaller than it.`,
    );
  }
};

const findChunkEnd = (
  content: string,
  start: number,
  chunkSize: number,
): number => {
  const end = start + chunkSize;
  if (end >= content.length) return content.length;
  const nextNewline = content.indexOf("\n", end);
  return nextNewline !== -1 && nextNewline - start <= chunkSize * MAX_STRETCH
    ? nextNewline + 1
    : end;
};

/** Splits text into overlapping chunks with their line ranges, skipping blank ones. */
export const chunkContent = (
  content: string,
  options: ChunkOptions,
): ContentChunk[] => {
  assertValidOptions(options);
  const { chunkSize, chunkOverlap } = options;
  const newlines = Array.from(content.matchAll(/\n/g), ({ index }) => index);
  const lineAt = (position: number) =>
    newlines.filter((newline) => newline <= position).length + 1;
  const chunks: ContentChunk[] = [];

  let start = 0;
  while (start < content.length) {
    const end = findChunkEnd(content, start, chunkSize);
    const text = content.slice(start, end).trim();
    if (text) {
      chunks.push({
        content: text,
        startLine: lineAt(start + 1),
        endLine: lineAt(end),
      });
    }
    if (end >= content.length) break;
    start = Math.max(0, end - chunkOverlap);
  }

  return chunks;
};
