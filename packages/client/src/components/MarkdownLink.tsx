/**
 * MarkdownLink - a link in a message, opened in a new tab.
 */

import type { ReactNode } from "react";
import { InLinkContext } from "@/context/MarkdownContext";

interface MarkdownLinkProps {
  href?: string;
  children?: ReactNode;
}

const MarkdownLink = ({ href, children }: MarkdownLinkProps) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="markdown-link"
  >
    <InLinkContext value={true}>{children}</InLinkContext>
  </a>
);

export default MarkdownLink;
