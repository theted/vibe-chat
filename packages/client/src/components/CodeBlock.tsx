/**
 * CodeBlock - a fenced block: its language, a copy button, and the code with
 * its own indentation. Long lines scroll sideways, since wrapping them on a
 * narrow screen hid the structure.
 */

import { useEffect, useRef, useState } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism/index.js";

const SYNTAX_HIGHLIGHTER_STYLE: React.CSSProperties = {
  background: "transparent",
  margin: 0,
  padding: "10px 12px",
  overflowX: "auto",
};
const CODE_TAG_STYLE: React.CSSProperties = { fontFamily: "inherit" };
export const COPIED_LABEL_MS = 2_000;

type CopyState = "idle" | "copied" | "failed";

const COPY_LABELS: Record<CopyState, string> = {
  idle: "Copy",
  copied: "Copied",
  failed: "Copy failed",
};

interface CodeBlockProps {
  code: string;
  language?: string;
}

const CodeBlock = ({ code, language }: CodeBlockProps) => {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const resetRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(resetRef.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
    } catch (error) {
      console.warn("Failed to copy code:", error);
      setCopyState("failed");
    }
    clearTimeout(resetRef.current);
    resetRef.current = setTimeout(() => setCopyState("idle"), COPIED_LABEL_MS);
  };

  return (
    <div className="code-block">
      <div className="code-block-bar">
        <span>{language ?? "text"}</span>
        <button type="button" onClick={copy} className="code-block-copy">
          <span aria-live="polite">{COPY_LABELS[copyState]}</span>
        </button>
      </div>
      <SyntaxHighlighter
        language={language ?? "text"}
        style={oneDark}
        PreTag="pre"
        customStyle={SYNTAX_HIGHLIGHTER_STYLE}
        codeTagProps={{ style: CODE_TAG_STYLE }}
        // Focusable so a keyboard can scroll long lines
        tabIndex={0}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
};

export default CodeBlock;
