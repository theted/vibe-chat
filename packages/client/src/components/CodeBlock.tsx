/**
 * CodeBlock - a fenced block: its language, a copy button, and the code with
 * its own indentation. Long lines scroll sideways, since wrapping them on a
 * narrow screen hid the structure.
 */

import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useCopyFeedback, type CopyState } from "./useCopyFeedback";

const SYNTAX_HIGHLIGHTER_STYLE: React.CSSProperties = {
  background: "transparent",
  margin: 0,
  padding: "10px 12px",
  overflowX: "auto",
};
const CODE_TAG_STYLE: React.CSSProperties = { fontFamily: "inherit" };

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
  const { copyState, copy } = useCopyFeedback();

  return (
    <div className="code-block">
      <div className="code-block-bar">
        <span>{language ?? "text"}</span>
        <button
          type="button"
          onClick={() => copy(code)}
          className="code-block-copy"
        >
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
