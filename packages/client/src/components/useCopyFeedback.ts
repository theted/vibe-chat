/**
 * useCopyFeedback - copies text to the clipboard and says for a moment how
 * that went, for a copy button's label.
 */

import { useEffect, useRef, useState } from "react";

const FEEDBACK_MS = 2_000;

export type CopyState = "idle" | "copied" | "failed";

export const useCopyFeedback = () => {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const resetRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(resetRef.current), []);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch (error) {
      console.warn("Copying to the clipboard failed:", error);
      setCopyState("failed");
    }
    clearTimeout(resetRef.current);
    resetRef.current = setTimeout(() => setCopyState("idle"), FEEDBACK_MS);
  };

  return { copyState, copy };
};
