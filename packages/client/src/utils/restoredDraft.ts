/**
 * The composer's text once a message that didn't post is handed back: the
 * message alone when the composer is empty, else after what is there, on
 * its own line. A message the draft already holds as whole lines isn't
 * added again; one that only turns up inside other text (`yes` in
 * `yesterday`) is.
 */
export const appendRestoredDraft = (
  draft: string,
  restored: string,
): string => {
  if (!draft.trim()) return restored;
  if (`\n${draft}\n`.includes(`\n${restored}\n`)) return draft;
  return `${draft.trimEnd()}\n${restored}`;
};
