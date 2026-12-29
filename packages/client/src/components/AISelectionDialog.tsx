/**
 * AISelectionDialog Component - Popover for selecting an AI to mention,
 * mounted while an @mention is being typed.
 * Enter, Tab or a click on a result inserts the mention in one step. The model
 * detail card stays reachable (ArrowRight or the row's info button) without
 * slowing down that main path; Enter on the card inserts too.
 * Capture-phase keyboard listener prevents Enter from propagating to the form.
 * Search/ranking lives in useAISearch; the detail card is AIDetailPreview.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useAISearch } from "@/hooks/useAISearch";
import { DIALOG_SPRING } from "@/config/dialogAnimations";
import AIDetailPreview from "./AIDetailPreview";
import AIMentionList from "./AIMentionList";
import type { MentionOption } from "@/utils/aiSearch";
import type { DialogPosition } from "@/types";

const DIALOG_Y_OFFSET = 10;
/** Matches the dialog's `w-80` class; used to keep it inside the viewport. */
const DIALOG_WIDTH = 320;
const VIEWPORT_MARGIN = 8;

type KeyActions = Partial<Record<string, () => void>>;

/**
 * The dialog opens upward from the input, so it is anchored by `bottom`
 * rather than `top` + translateY(-100%): framer-motion owns `transform` for
 * the open animation and resets it to `none` when the animation ends, which
 * silently dropped the translate and pushed the list off-screen.
 * `left` is clamped so a dialog near the right edge stays reachable.
 */
const getAnchorStyle = ({ x, y }: DialogPosition) => {
  const maxLeft = Math.max(
    VIEWPORT_MARGIN,
    window.innerWidth - DIALOG_WIDTH - VIEWPORT_MARGIN,
  );
  return {
    left: Math.min(Math.max(x, VIEWPORT_MARGIN), maxLeft),
    bottom: Math.max(VIEWPORT_MARGIN, window.innerHeight - y + DIALOG_Y_OFFSET),
  };
};

interface AISelectionDialogProps {
  onClose: () => void;
  onSelect: (aiName: string) => void;
  searchTerm: string;
  /** Viewport coordinates of the input the dialog opens above */
  position: DialogPosition;
}

const AISelectionDialog = ({
  onClose,
  onSelect,
  searchTerm,
  position,
}: AISelectionDialogProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  /** The model whose detail card is open; the list shows without one */
  const [detailItem, setDetailItem] = useState<MentionOption | null>(null);

  const { filteredAIs, normalizedTerm } = useAISearch(searchTerm);
  const closeDetail = () => setDetailItem(null);

  // Typing a new term abandons whatever detail card was open
  useEffect(() => setDetailItem(null), [normalizedTerm]);

  useEffect(() => setActiveIndex(0), [filteredAIs.length]);

  const selectItem = (item: MentionOption) => {
    onSelect(item.name);
    closeDetail();
  };

  const moveActive = (step: number) =>
    setActiveIndex(
      (index) => (index + step + filteredAIs.length) % filteredAIs.length,
    );

  const getDetailKeyActions = (item: MentionOption): KeyActions => ({
    Escape: closeDetail,
    ArrowLeft: closeDetail,
    Enter: () => selectItem(item),
    Tab: () => selectItem(item),
  });

  const getListKeyActions = (): KeyActions => {
    const activeItem = filteredAIs[activeIndex] ?? filteredAIs[0];
    if (!activeItem) return { Escape: onClose };
    return {
      Escape: onClose,
      ArrowDown: () => moveActive(1),
      ArrowUp: () => moveActive(-1),
      ArrowRight: () => setDetailItem(activeItem),
      Enter: () => selectItem(activeItem),
      Tab: () => selectItem(activeItem),
    };
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    // Shift+Tab keeps its usual focus-backwards meaning in the list
    if (!detailItem && event.key === "Tab" && event.shiftKey) return;

    const keyActions = detailItem
      ? getDetailKeyActions(detailItem)
      : getListKeyActions();
    const runAction = keyActions[event.key];
    if (!runAction) return;

    // preventDefault on keydown also cancels the keypress the composer
    // listens to for Enter-to-send, so an Enter here only inserts the mention
    event.preventDefault();
    event.stopPropagation();
    runAction();
  };

  // Capture phase, so Enter never leaks to the form. The listener is
  // registered once and reads the current handler through a ref; binding it
  // directly would re-subscribe on every keystroke, since filteredAIs and
  // activeIndex change as the user types.
  const handleKeyDownRef = useRef(handleKeyDown);
  handleKeyDownRef.current = handleKeyDown;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDownRef.current(event);
    document.addEventListener("keydown", listener, true);
    return () => document.removeEventListener("keydown", listener, true);
  }, []);

  // A spaced term that matches nothing is ordinary prose rather than a mention
  // in progress, so get the empty list out of the way instead of hovering it
  // over the input until the word cap is hit.
  useEffect(() => {
    if (normalizedTerm.includes(" ") && filteredAIs.length === 0) onClose();
  }, [filteredAIs.length, normalizedTerm, onClose]);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!dialogRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [onClose]);

  // Portal to <body>: the dialog is positioned with viewport coords from
  // getBoundingClientRect, but its mount point lives inside the chat surface,
  // which uses backdrop-blur (a containing block for position: fixed) plus
  // overflow-hidden. Rendered in place, the dialog is repositioned relative to
  // that box and clipped out of view. A body portal escapes both.
  return createPortal(
    <motion.div
      ref={dialogRef}
      className="fixed z-[9999] w-80 overflow-hidden rounded-xl border border-line bg-raised text-fg shadow-2xl shadow-black/40"
      initial={{ opacity: 0, y: 12, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={DIALOG_SPRING}
      style={getAnchorStyle(position)}
    >
      <AnimatePresence mode="wait">
        {detailItem ? (
          <AIDetailPreview
            key="detail"
            item={detailItem}
            onBack={closeDetail}
            onConfirm={() => selectItem(detailItem)}
          />
        ) : (
          <AIMentionList
            key="list"
            filteredAIs={filteredAIs}
            normalizedTerm={normalizedTerm}
            searchTerm={searchTerm}
            activeIndex={activeIndex}
            onActiveIndexChange={setActiveIndex}
            onSelect={selectItem}
            onOpenDetail={setDetailItem}
          />
        )}
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
};

export default AISelectionDialog;
