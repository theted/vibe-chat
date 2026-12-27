/**
 * An image in a message is shown as a link to it, so it is fetched only when
 * a reader chooses to open it.
 */

import { useContext } from "react";
import { InLinkContext } from "@/context/MarkdownContext";

interface MarkdownImageProps {
  src?: string;
  alt?: string;
}

const MarkdownImage = ({ src, alt }: MarkdownImageProps) => {
  const isInLink = useContext(InLinkContext);
  const label = `Image: ${alt || src || "no address"}`;
  if (isInLink || !src) return <span>{label}</span>;
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="markdown-link"
    >
      {label}
    </a>
  );
};

export default MarkdownImage;
