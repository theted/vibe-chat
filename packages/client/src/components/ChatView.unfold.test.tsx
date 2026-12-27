import { fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COLLAPSE_ABOVE_PX } from "@/constants/chat";
import ChatView from "./ChatView";

const nothing = () => {};

describe("opening a folded answer at the end of the chat", () => {
  afterEach(() => vi.restoreAllMocks());

  it("stops following, so the next message leaves the reader in place", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
      COLLAPSE_ABOVE_PX + 1,
    );
    // The transcript as it measures once the answer is at full height
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(
      2000,
    );
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
    render(
      <BrowserRouter>
        <ChatView
          theme="light"
          toggleTheme={nothing}
          connectionStatus={{ connected: true }}
          roomInfo={{ topic: "General" }}
          username="Ada"
          isAuthenticated
          participants={[]}
          messages={[
            {
              id: "1",
              sender: "Claude",
              senderType: "ai",
              content: "A long answer",
              timestamp: Date.now(),
            },
          ]}
          typingUsers={[]}
          typingAIs={[]}
          onLogout={nothing}
          onJoin={nothing}
          onUsernameChange={nothing}
          onSendMessage={() => true}
          onTypingStart={nothing}
          onTypingStop={nothing}
          onModelSelect={nothing}
          error={null}
        />
      </BrowserRouter>,
    );

    fireEvent.click(screen.getByText("Show the whole answer"));

    expect(screen.getByLabelText("Jump to latest message")).toBeInTheDocument();
  });
});
