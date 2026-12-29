/**
 * MessageMarkdown - renders a message body as markdown. Human, AI and @Chat
 * messages all go through here so links, mentions and code look the same
 * whoever wrote them.
 */

import { useMemo, type PropsWithChildren } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { InFenceContext, MentionNamesContext } from "@/context/MarkdownContext";
import { formatMentionsForMarkdown } from "@/utils/chatMentions";
import MarkdownCodeBlock from "./MarkdownCodeBlock";
import MarkdownImage from "./MarkdownImage";
import MarkdownLink from "./MarkdownLink";
import type { AiParticipant } from "@ai-chat/ai-configs";

// gfm turns bare URLs into links; breaks keeps a typed newline as a new line
// instead of folding it into the paragraph, as people expect in a chat box
const REMARK_PLUGINS = [remarkGfm, remarkBreaks];

const Heading = ({ children }: PropsWithChildren) => <h4>{children}</h4>;

const MARKDOWN_COMPONENTS: Components = {
  h1: Heading,
  h2: Heading,
  pre: ({ children }) => (
    <InFenceContext value={true}>{children}</InFenceContext>
  ),
  code: MarkdownCodeBlock,
  img: MarkdownImage,
  ul: ({ children }) => <ul className="markdown-list">{children}</ul>,
  ol: ({ children }) => <ol className="markdown-list">{children}</ol>,
  a: MarkdownLink,
  table: ({ children }) => (
    <div className="markdown-table">
      <table>{children}</table>
    </div>
  ),
};

interface MessageMarkdownProps {
  content: string;
  aiParticipants: AiParticipant[];
  participantMentions: string[];
}

const MessageMarkdown = ({
  content,
  aiParticipants,
  participantMentions,
}: MessageMarkdownProps) => {
  const mentionNames = useMemo(
    () => ({ aiParticipants, participantMentions }),
    [aiParticipants, participantMentions],
  );

  const markdown = useMemo(
    () =>
      formatMentionsForMarkdown(content, aiParticipants, participantMentions),
    [content, aiParticipants, participantMentions],
  );

  return (
    <MentionNamesContext value={mentionNames}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        components={MARKDOWN_COMPONENTS}
      >
        {markdown}
      </ReactMarkdown>
    </MentionNamesContext>
  );
};

export default MessageMarkdown;
