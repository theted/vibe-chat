/**
 * useDialogFocus - keyboard focus for a modal dialog: it moves in when the
 * dialog opens, Tab goes round inside, and it returns to whatever opened the
 * dialog once that closes.
 */

import { useEffect, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const getFocusable = (panel: HTMLElement): HTMLElement[] =>
  [...panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    // Older browsers lack checkVisibility; there everything counts
    (element) => element.checkVisibility?.() ?? true,
  );

/** Wrap Tab at the dialog's ends, and bring focus from outside back in. */
const keepTabInside = (event: KeyboardEvent, panel: HTMLElement) => {
  if (event.key !== "Tab") return;
  const focusable = getFocusable(panel);
  // Nothing to go to, e.g. the drawer on a window widened past its breakpoint
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const { activeElement } = document;
  const isInside = activeElement !== panel && panel.contains(activeElement);
  const edge = event.shiftKey ? first : last;
  if (isInside && activeElement !== edge) return;

  event.preventDefault();
  (event.shiftKey ? last : first).focus();
};

/**
 * @param panelRef the dialog's panel, focusable itself (tabIndex -1)
 * @param isActive open and rendered; false as soon as it starts to close
 */
export const useDialogFocus = (
  panelRef: RefObject<HTMLElement | null>,
  isActive: boolean,
) => {
  useEffect(() => {
    const panel = panelRef.current;
    if (!isActive || !panel) return;

    const opener = document.activeElement;
    if (!panel.contains(opener)) panel.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => keepTabInside(event, panel);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      // Focus that has already gone elsewhere on the page stays there
      const { activeElement } = document;
      const isLeftBehind =
        !activeElement ||
        activeElement === document.body ||
        panel.contains(activeElement);
      if (isLeftBehind && opener instanceof HTMLElement) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [panelRef, isActive]);
};
