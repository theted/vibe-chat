/**
 * MarkdownCodeBlock Component - code renderer for chat markdown: renders
 * mention-only code spans as chips, short snippets as inline code, and
 * multi-line blocks with syntax highlighting.
 */

import { useContext, type ReactNode } from "react";
import { InFenceContext } from "@/context/MarkdownContext";
import CodeBlock from "./CodeBlock";
import MentionChip from "./MentionChip";
import { findMentionMatches } from "@/utils/mentions";
import type { AiParticipant } from "@/config/aiParticipants";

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
  className = "",
  children,
  node: _node,
  aiParticipants,
  participantMentions,
  ...props
}: MarkdownCodeBlockProps) => {
  const isFenced = useContext(InFenceContext);
  const code = String(children).replace(/\n$/, "");

  // Inside a fence it is code, whatever it looks like
  if (!isFenced) {
    const text = code.trim();
    const isMention = findMentionMatches(
      text,
      aiParticipants,
      participantMentions,
    ).some(({ start, end }) => start === 0 && end === text.length);

    // A known mention, or something shaped like a bare handle. `@types/node`
    // and `@scope/pkg` are package names, not people.
    if (isMention || BARE_HANDLE_PATTERN.test(text)) {
      return <MentionChip text={text} aiParticipants={aiParticipants} />;
    }

    // react-markdown 9 gives fenced and inline code the same node type. A
    // fence is known by the `pre` around it; lines alone tell the rest apart.
    if (!code.includes("\n")) {
      return (
        <code className={`inline-code ${className}`} {...props}>
          {code}
        </code>
      );
    }
  }

  const language = /language-([\w+#-]+)/.exec(className)?.[1];
  return <CodeBlock code={code} language={language} />;
};

export default MarkdownCodeBlock;
