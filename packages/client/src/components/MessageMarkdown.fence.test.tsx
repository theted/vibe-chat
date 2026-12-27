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

describe("MessageMarkdown fences", () => {
  it.each([
    ["a one-line command", "```bash\nbun install\n```", "bun install"],
    ["a one-line unlabelled fence", "```\nls -la\n```", "ls -la"],
    ["a lone decorator", "```python\n@dataclass\n```", "@dataclass"],
  ])("renders %s as a block", (_label, content, code) => {
    const { container } = renderBody(content);

    expect(container.querySelector("pre")).toHaveTextContent(code);
    expect(container.querySelector(".inline-code, .mention-chip")).toBeNull();
  });

  it("keeps an inline span inline", () => {
    const { container } = renderBody("run `bun install` first");

    expect(container.querySelector("pre")).toBeNull();
    expect(container.querySelector(".inline-code")).toHaveTextContent(
      "bun install",
    );
  });
});
