/**
 * MarkdownCodeBlock Component - code renderer for chat markdown: renders
 * mention-only code spans as chips, short snippets as inline code, and
 * multi-line blocks with syntax highlighting.
 */

import { useContext, type ReactNode } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism/index.js";
import MentionChip from "./MentionChip";
import { InFenceContext } from "@/context/MarkdownContext";
import { findMentionMatches } from "@/utils/mentions";
import type { AiParticipant } from "@/config/aiParticipants";

const SYNTAX_HIGHLIGHTER_STYLE: React.CSSProperties = {
  background: "transparent",
  margin: "15px 0",
  padding: 10,
};
const CODE_TAG_STYLE: React.CSSProperties = { fontFamily: "inherit" };
const BARE_HANDLE_PATTERN = /^@[\w.-]+$/;

interface MarkdownCodeBlockProps {
  className?: string;
  children?: ReactNode;
  /** Passed by react-markdown; unused, kept out of the DOM props. */
  node?: unknown;
  aiParticipants: AiParticipant[];
  participantMentions: string[];
}

const MarkdownCodeBlock = ({
  className,
  children,
  node: _node,
  aiParticipants,
  participantMentions,
  ...props
}: MarkdownCodeBlockProps) => {
  const isFenced = useContext(InFenceContext);
  const languageMatch = /language-([\w+#-]+)/.exec(className || "");
  const normalizedChildren = String(children).replace(/\n$/, "");
  const trimmedChildren = normalizedChildren.trim();
  const mentionMatches = findMentionMatches(
    trimmedChildren,
    aiParticipants,
    participantMentions,
  );
  const mentionMatch = mentionMatches.find(
    (match) => match.start === 0 && match.end === trimmedChildren.length,
  );

  // A known mention, or something shaped like a bare handle. `@types/node`
  // and `@scope/pkg` are package names, not people.
  // Inside a fence it is code, whatever it looks like
  if (
    !isFenced &&
    (mentionMatch || BARE_HANDLE_PATTERN.test(trimmedChildren))
  ) {
    return (
      <MentionChip text={trimmedChildren} aiParticipants={aiParticipants} />
    );
  }

  // react-markdown 9 gives fenced and inline code the same node type, so a
  // block is told apart by its content: one that spans lines is a block,
  // with or without a language
  if (!isFenced && !normalizedChildren.includes("\n")) {
    return (
      <code className={`inline-code ${className || ""}`} {...props}>
        {normalizedChildren}
      </code>
    );
  }

  return (
    <SyntaxHighlighter
      language={languageMatch ? languageMatch[1] : "text"}
      style={oneDark}
      PreTag="pre"
      wrapLongLines
      customStyle={SYNTAX_HIGHLIGHTER_STYLE}
      codeTagProps={{ style: CODE_TAG_STYLE }}
      className={`code-block ${className || ""}`.trim()}
      {...props}
    >
      {normalizedChildren}
    </SyntaxHighlighter>
  );
};

export default MarkdownCodeBlock;
