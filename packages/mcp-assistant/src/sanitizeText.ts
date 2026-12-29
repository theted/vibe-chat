/**
 * Lone UTF-16 surrogates (half an emoji left by a size cap) break the JSON of
 * Chroma and Anthropic requests; toWellFormed (Bun, Node 20+) swaps them for
 * U+FFFD.
 */
export const sanitizeText = (text: string): string =>
  (text as string & { toWellFormed: () => string }).toWellFormed();
