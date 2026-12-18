/**
 * The composer's text once a message that didn't post is handed back: the
 * message alone when the composer is empty, else after what is there, on
 * its own line. Text the draft already holds isn't added again.
 */
export const appendRestoredDraft = (
  draft: string,
  restored: string,
): string => {
  if (!draft.trim()) return restored;
  if (draft.includes(restored)) return draft;
  return `${draft.trimEnd()}\n${restored}`;
};
