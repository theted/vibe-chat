/**
 * Stream text to the console with a delay between words
 * @param text - The text to stream
 * @param prefix - Prefix to add before the text (e.g., "[AI Name]: ")
 * @param wordDelayMs - Delay between words in milliseconds
 * @returns Promise that resolves when streaming is complete
 */
export const streamText = async (
  text: string,
  prefix: string = "",
  wordDelayMs: number = 30,
): Promise<void> => {
  process.stdout.write(prefix);

  const words = text.split(/\s+/);

  for (let i = 0; i < words.length; i++) {
    process.stdout.write(words[i]);
    if (i < words.length - 1) process.stdout.write(" ");
    await new Promise((resolve) => setTimeout(resolve, wordDelayMs));
  }

  process.stdout.write("\n");
};
