import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MESSAGE_MAX_LENGTH } from "@ai-chat/ai-configs";
import { ROOM_STARTERS } from "@/config/roomStarters";
import MessageInput from "./MessageInput";

vi.mock("./AISelectionDialog", () => ({
  default: ({ searchTerm }: { searchTerm: string }) => (
    <div data-testid="ai-selection-dialog">search:{searchTerm}</div>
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

    // Typed-over text used to win, and the refused message was lost
    it("puts a refused message back, after anything typed since", () => {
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
      expect(input.value).toBe("newer\ntoo fast");
    });
  });

  describe("starters", () => {
    const [first, second] = ROOM_STARTERS;
    const getComposer = () => screen.getByRole("textbox", { name: "Message" });

    it("writes a picked one into the composer without sending it", () => {
      const { rerender } = render(<MessageInput {...defaultProps} />);
      getComposer().blur();

      rerender(<MessageInput {...defaultProps} starter={{ content: first }} />);

      expect(getComposer()).toHaveValue(first);
      expect(getComposer()).toHaveFocus();
      expect(defaultProps.onSendMessage).not.toHaveBeenCalled();
    });

    it("swaps one for another, but keeps what was typed", () => {
      const { rerender } = render(
        <MessageInput {...defaultProps} starter={{ content: first }} />,
      );
      rerender(
        <MessageInput {...defaultProps} starter={{ content: second }} />,
      );
      expect(getComposer()).toHaveValue(second);

      fireEvent.change(getComposer(), { target: { value: "my own words" } });
      rerender(<MessageInput {...defaultProps} starter={{ content: first }} />);
      expect(getComposer()).toHaveValue(`my own words\n${first}`);
    });

    it("can be picked again after it was sent or deleted", () => {
      const { rerender } = render(
        <MessageInput {...defaultProps} starter={{ content: first }} />,
      );
      fireEvent.change(getComposer(), { target: { value: "" } });

      rerender(<MessageInput {...defaultProps} starter={{ content: first }} />);

      expect(getComposer()).toHaveValue(first);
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

  describe("for a guest", () => {
    const getComposer = () =>
      screen.queryByRole("textbox", { name: "Message" });

    it("offers one way to join instead of a composer", () => {
      const onJoin = vi.fn();
      render(<MessageInput {...defaultProps} disabled onJoin={onJoin} />);

      expect(getComposer()).toBeNull();
      expect(screen.getAllByRole("button")).toHaveLength(1);
      fireEvent.click(screen.getByRole("button", { name: "Join to talk" }));
      expect(onJoin).toHaveBeenCalledTimes(1);
    });

    // A rejoin the server refused leaves the user a guest mid-sentence
    it("keeps a draft on screen, under the bar", () => {
      const { rerender } = render(<MessageInput {...defaultProps} />);
      fireEvent.change(getComposer()!, { target: { value: "half a thought" } });

      rerender(<MessageInput {...defaultProps} disabled onJoin={vi.fn()} />);

      expect(getComposer()).toHaveValue("half a thought");
      expect(getComposer()).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Join to talk" }),
      ).toBeInTheDocument();
    });

    it("shows a message handed back after the seat was lost", () => {
      const props = { ...defaultProps, disabled: true, onJoin: vi.fn() };
      const { rerender } = render(<MessageInput {...props} />);

      rerender(
        <MessageInput
          {...props}
          restoredDraft={{ content: "never arrived", rejectedAt: 1 }}
        />,
      );

      expect(getComposer()).toHaveValue("never arrived");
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

  describe("@Chat tip", () => {
    beforeEach(() => localStorage.clear());

    const getTip = () =>
      screen.queryByRole("complementary", { name: "About @Chat" });

    it("describes the composer until dismissed, then hands focus back", () => {
      render(<MessageInput {...defaultProps} hasChatTip />);
      const textarea = screen.getByRole("textbox", { name: "Message" });
      expect(textarea).toHaveAccessibleDescription(/file a GitHub issue/);

      const dismiss = screen.getByRole("button", { name: "Got it" });
      dismiss.focus();
      fireEvent.click(dismiss);

      expect(getTip()).toBeNull();
      expect(textarea).toHaveFocus();
      expect(textarea).not.toHaveAttribute("aria-describedby");
    });

    it("goes away once a message to @Chat is sent, not when refused", () => {
      const onSendMessage = vi.fn().mockReturnValueOnce(false);
      render(
        <MessageInput
          {...defaultProps}
          hasChatTip
          onSendMessage={onSendMessage}
        />,
      );
      const textarea = screen.getByRole("textbox", { name: "Message" });
      fireEvent.change(textarea, { target: { value: "hey @Chat, hi" } });

      fireEvent.submit(textarea.closest("form")!);
      expect(getTip()).toBeInTheDocument();

      onSendMessage.mockReturnValueOnce(true);
      fireEvent.submit(textarea.closest("form")!);
      expect(getTip()).toBeNull();
    });

    it("stays out of the way unless asked for", () => {
      render(<MessageInput {...defaultProps} />);

      expect(getTip()).toBeNull();
    });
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
