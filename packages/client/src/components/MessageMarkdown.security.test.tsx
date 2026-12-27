import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MessageMarkdown from "./MessageMarkdown";

const renderBody = (content: string) =>
  render(
    <MessageMarkdown
      content={content}
      aiParticipants={[]}
      participantMentions={[]}
    />,
  );

describe("MessageMarkdown images", () => {
  it("links to an image instead of loading it", () => {
    const { container } = renderBody("![a cat](https://example.com/cat.png)");

    expect(container.querySelector("img")).toBeNull();
    const link = container.querySelector("a");
    expect(link).toHaveAttribute("href", "https://example.com/cat.png");
    expect(link).toHaveTextContent("Image: a cat");
  });

  it("does not nest a link inside a linked image", () => {
    const { container } = renderBody(
      "[![badge](https://example.com/b.svg)](https://example.com)",
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("a")).toHaveLength(1);
  });

  it("drops a script address", () => {
    const { container } = renderBody("![x](javascript:alert(1))");

    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
