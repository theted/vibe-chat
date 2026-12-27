/**
 * CollapsibleBody - folds a very long answer so it doesn't push everyone else
 * off the screen in a busy room. The text stays in the page (search and
 * screen readers reach it); focusing something inside opens it.
 */

import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { COLLAPSE_ABOVE_PX } from "@/constants/chat";
import { UnfoldContext } from "@/context/UnfoldContext";

interface CollapsibleBodyProps {
  children: ReactNode;
}

const CollapsibleBody = ({ children }: CollapsibleBodyProps) => {
  const id = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [isTall, setIsTall] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const onUnfold = useContext(UnfoldContext);

  // After the commit, so the position is read with the answer at full height
  useEffect(() => {
    if (isOpen) onUnfold();
  }, [isOpen, onUnfold]);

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
