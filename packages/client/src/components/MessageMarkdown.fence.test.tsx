import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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

  it("keeps a block in place when a new name enters the room", () => {
    const content = "```js\nconst a = 1;\n```\n\nask `@bob_l`";
    const { container, rerender } = renderBody(content);
    const block = container.querySelector("pre");

    rerender(
      <MessageMarkdown
        content={content}
        aiParticipants={[]}
        participantMentions={["bob_l"]}
      />,
    );

    expect(block).not.toBeNull();
    expect(container.querySelector("pre")).toBe(block);
  });

  it("copies the block's code", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderBody("```js\nconst a = 1;\n  a();\n```");

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(writeText).toHaveBeenCalledWith("const a = 1;\n  a();");
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });
});
