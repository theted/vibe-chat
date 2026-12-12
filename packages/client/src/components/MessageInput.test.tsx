import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MESSAGE_MAX_LENGTH } from "@ai-chat/ai-configs";
import { STORAGE_KEYS } from "@/constants/storage";
import MessageInput from "./MessageInput";

vi.mock("./AISelectionDialog", () => ({
  default: ({ searchTerm }: { searchTerm: string }) => (
    <div data-testid="ai-selection-dialog">search:{searchTerm}</div>
  ),
}));

vi.mock("./Icon", () => ({
  default: ({ name }: { name: string }) => (
    <span data-testid={`icon-${name}`}>icon-{name}</span>
  ),
}));

describe("MessageInput", () => {
  const defaultProps = {
    onSendMessage: vi.fn(),
    onTypingStart: vi.fn(),
    onTypingStop: vi.fn(),
    disabled: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // The first-use @Chat tip claims the first Escape; it has its own tests
    // in MessageInput.chatTip.test.tsx
    localStorage.setItem(STORAGE_KEYS.CHAT_TIP_SEEN, "1");
  });

  describe("drafts", () => {
    const typeAndSend = (text: string) => {
      const input = screen.getByPlaceholderText(/@ to mention/i);
      fireEvent.change(input, { target: { value: text } });
      fireEvent.submit(input.closest("form") as HTMLFormElement);
      return input as HTMLTextAreaElement;
    };

    it("caps the composer at the length the server accepts", () => {
      render(<MessageInput {...defaultProps} />);

      expect(screen.getByPlaceholderText(/@ to mention/i)).toHaveAttribute(
        "maxLength",
        String(MESSAGE_MAX_LENGTH),
      );
    });

    it("clears after a send, but keeps a draft the app refused", () => {
      const onSendMessage = vi.fn().mockReturnValueOnce(true);
      render(<MessageInput {...defaultProps} onSendMessage={onSendMessage} />);

      expect(typeAndSend("hello").value).toBe("");

      onSendMessage.mockReturnValueOnce(false);
      expect(typeAndSend("/shrug").value).toBe("/shrug");
    });

    it("puts a refused message back, unless something new was typed", () => {
      const { rerender } = render(<MessageInput {...defaultProps} />);
      const input = screen.getByPlaceholderText(
        /@ to mention/i,
      ) as HTMLTextAreaElement;

      rerender(
        <MessageInput
          {...defaultProps}
          restoredDraft={{ content: "too fast", rejectedAt: 1 }}
        />,
      );
      expect(input.value).toBe("too fast");

      fireEvent.change(input, { target: { value: "newer" } });
      rerender(
        <MessageInput
          {...defaultProps}
          restoredDraft={{ content: "too fast", rejectedAt: 2 }}
        />,
      );
      expect(input.value).toBe("newer");
    });
  });

  describe("quote-replies", () => {
    const replyingTo = {
      id: "m1",
      senderType: "user" as const,
      sender: "Skylar",
      content: "Tabs or spaces?",
      timestamp: Date.now(),
    };

    it("shows who is being replied to", () => {
      render(<MessageInput {...defaultProps} replyingTo={replyingTo} />);

      expect(screen.getByText("Replying to")).toBeInTheDocument();
      expect(screen.getByText("Skylar")).toBeInTheDocument();
      expect(screen.getByText("Tabs or spaces?")).toBeInTheDocument();
    });

    it("cancels with Escape or the close button", () => {
      const onCancelReply = vi.fn();
      render(
        <MessageInput
          {...defaultProps}
          replyingTo={replyingTo}
          onCancelReply={onCancelReply}
        />,
      );

      fireEvent.keyDown(screen.getByPlaceholderText(/@ to mention/i), {
        key: "Escape",
      });
      fireEvent.click(screen.getByRole("button", { name: "Cancel reply" }));

      expect(onCancelReply).toHaveBeenCalledTimes(2);
    });
  });

  it("shows AI selection dialog while typing an @mention", () => {
    render(<MessageInput {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/@ to mention/i);

    fireEvent.change(textarea, { target: { value: "@Gr", selectionStart: 3 } });

    const dialog = screen.getByTestId("ai-selection-dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent("search:Gr");
  });

  it("opens the AI selection dialog even if selectionStart is unavailable", () => {
    render(<MessageInput {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/@ to mention/i);

    fireEvent.change(textarea, { target: { value: "@gr" } });

    expect(screen.getByTestId("ai-selection-dialog")).toHaveTextContent(
      "search:gr",
    );
  });

  it("opens the AI selection dialog when selectionEnd is available", () => {
    render(<MessageInput {...defaultProps} />);
    const textarea = screen.getByPlaceholderText(/@ to mention/i);

    fireEvent.change(textarea, {
      target: { value: "@gra", selectionStart: null, selectionEnd: 4 },
    });

    expect(screen.getByTestId("ai-selection-dialog")).toHaveTextContent(
      "search:gra",
    );
  });

  describe("slash commands", () => {
    it("lists the commands matching what's typed after /", () => {
      render(<MessageInput {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/@ to mention/i);

      fireEvent.change(textarea, { target: { value: "/" } });
      const commands = screen.getByRole("list", { name: "Commands" });
      expect(commands).toHaveTextContent("/clear");
      expect(commands).toHaveTextContent("/debug");

      fireEvent.change(textarea, { target: { value: "/de" } });
      expect(commands).not.toHaveTextContent("/clear");

      fireEvent.change(textarea, { target: { value: "/debug now" } });
      expect(screen.queryByRole("list", { name: "Commands" })).toBeNull();
    });

    it("completes a command with Tab or a click", () => {
      render(<MessageInput {...defaultProps} />);
      const textarea = screen.getByPlaceholderText(/@ to mention/i);

      fireEvent.change(textarea, { target: { value: "/cl" } });
      fireEvent.keyDown(textarea, { key: "Tab" });
      expect(textarea).toHaveValue("/clear");

      fireEvent.change(textarea, { target: { value: "/" } });
      fireEvent.click(screen.getByRole("button", { name: /\/debug/ }));
      expect(textarea).toHaveValue("/debug");
    });
  });

  describe("mention hints", () => {
    // Explicit roster so the test survives model retirements
    const aiParticipants = [
      {
        id: "OPENAI_GPT6_2_ASTRA",
        name: "GPT-6.2 Astra",
        alias: "gpt-6.2-astra",
        provider: "OpenAI",
        status: "active" as const,
        emoji: "🌄",
      },
    ];

    it("offers the handle a near-miss mention meant and fixes the draft", () => {
      render(
        <MessageInput {...defaultProps} aiParticipants={aiParticipants} />,
      );
      const textarea = screen.getByPlaceholderText(/@ to mention/i);

      fireEvent.change(textarea, {
        target: { value: "@gpt-6-2-astr what now?" },
      });
      fireEvent.click(screen.getByRole("button", { name: "@gpt-6-2-astra" }));

      expect(textarea).toHaveValue("@gpt-6-2-astra what now?");
      expect(screen.queryByRole("list", { name: "Mention hints" })).toBeNull();
    });

    it("stays quiet for a dotted handle that already routes", () => {
      render(
        <MessageInput {...defaultProps} aiParticipants={aiParticipants} />,
      );
      fireEvent.change(screen.getByPlaceholderText(/@ to mention/i), {
        target: { value: "@gpt-6.2-astra what now?" },
      });

      expect(screen.queryByRole("list", { name: "Mention hints" })).toBeNull();
    });
  });
});
