import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MarkdownCodeBlock from "./MarkdownCodeBlock";

vi.mock("./MentionChip", () => ({
  default: ({ text }: { text: string }) => (
    <span data-testid="mention-chip">{text}</span>
  ),
}));

const renderCode = (children: string, className?: string) =>
  render(
    <MarkdownCodeBlock
      className={className}
      aiParticipants={[]}
      participantMentions={[]}
    >
      {children}
    </MarkdownCodeBlock>,
  );

describe("MarkdownCodeBlock", () => {
  it("renders an unlabelled multi-line fence as a block", () => {
    const { container } = renderCode("const a = 1;\nconst b = 2;\n");

    expect(container.querySelector("pre")).not.toBeNull();
    expect(container.querySelector(".inline-code")).toBeNull();
  });

  it("renders a labelled fence as a block", () => {
    const { container } = renderCode("x = 1\ny = 2\n", "language-python");
    expect(container.querySelector("pre")).not.toBeNull();
  });

  it("renders a short span as inline code", () => {
    const { container } = renderCode("npm install");
    expect(container.querySelector(".inline-code")).toHaveTextContent(
      "npm install",
    );
  });

  it.each(["@types/node", "@scope/pkg"])(
    "keeps the package name %s as code",
    (name) => {
      renderCode(name);
      expect(screen.queryByTestId("mention-chip")).toBeNull();
      expect(screen.getByText(name)).toHaveClass("inline-code");
    },
  );

  it("turns a bare handle into a mention chip", () => {
    renderCode("@claude");
    expect(screen.getByTestId("mention-chip")).toHaveTextContent("@claude");
  });
});
