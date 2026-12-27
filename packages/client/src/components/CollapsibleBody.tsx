/**
 * CollapsibleBody - folds a very long answer so it doesn't push everyone else
 * off the screen in a busy room. The text stays in the page (search and
 * screen readers reach it); focusing something inside opens it.
 */

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** Folds only past this height, so a fold never hides just a few lines. */
export const COLLAPSE_ABOVE_PX = 560;

interface CollapsibleBodyProps {
  children: ReactNode;
}

const CollapsibleBody = ({ children }: CollapsibleBodyProps) => {
  const id = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [isTall, setIsTall] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  // Watched, because fonts and code highlighting settle after first paint
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => setIsTall(content.offsetHeight > COLLAPSE_ABOVE_PX);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const isFolded = isTall && !isOpen;

  return (
    <>
      <div
        id={id}
        className={isFolded ? "folded-body" : undefined}
        onFocus={isFolded ? () => setIsOpen(true) : undefined}
      >
        <div ref={contentRef}>{children}</div>
      </div>
      {isTall && (
        <button
          type="button"
          className="fold-toggle"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls={id}
        >
          {isOpen ? "Show less" : "Show the whole answer"}
        </button>
      )}
    </>
  );
};

export default CollapsibleBody;
