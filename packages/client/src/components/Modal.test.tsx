import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useModal } from "@/hooks/useModal";
import LoginModal from "./LoginModal";
import Modal from "./Modal";

const renderModal = (state: { isOpen: boolean; isVisible: boolean }) => {
  const onClose = vi.fn();
  render(
    <Modal
      {...state}
      onClose={onClose}
      label="Settings"
      backdropLabel="Close settings menu"
      className="max-w-xs"
    >
      body
    </Modal>,
  );
  return onClose;
};

describe("Modal", () => {
  it("is a named modal dialog that its backdrop closes", () => {
    const onClose = renderModal({ isOpen: true, isVisible: true });

    expect(screen.getByRole("dialog", { name: "Settings" })).toHaveAttribute(
      "aria-modal",
      "true",
    );
    const backdrop = screen.getByRole("button", {
      name: "Close settings menu",
    });
    fireEvent.click(backdrop);
    fireEvent.keyDown(backdrop, { key: "Enter" });
    fireEvent.keyDown(backdrop, { key: "a" });

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("hides from assistive tech while it fades out, then unmounts", () => {
    renderModal({ isOpen: false, isVisible: true });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("body")).toHaveAttribute("aria-hidden", "true");
  });

  it("renders nothing once closed", () => {
    renderModal({ isOpen: false, isVisible: false });

    expect(screen.queryByText("body")).toBeNull();
  });
});

describe("keyboard focus", () => {
  const Page = () => {
    const modal = useModal();
    return (
      <>
        <button onClick={modal.open}>Open</button>
        <Modal
          {...modal}
          onClose={modal.close}
          label="Settings"
          backdropLabel="Close settings menu"
          className="max-w-xs"
        >
          <button>First</button>
          <button disabled>Unavailable</button>
          <button onClick={modal.close}>Last</button>
        </Modal>
      </>
    );
  };
  const button = (name: string) => screen.getByRole("button", { name });
  const openDialog = async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(button("Open"));
    return user;
  };

  it("moves into the dialog when it opens", async () => {
    await openDialog();

    expect(screen.getByRole("dialog")).toHaveFocus();
  });

  it("goes round inside the dialog, never to the page behind it", async () => {
    const user = await openDialog();

    await user.tab();
    expect(button("First")).toHaveFocus();
    await user.tab();
    expect(button("Last")).toHaveFocus();
    await user.tab();
    expect(button("First")).toHaveFocus();
    await user.tab({ shift: true });
    expect(button("Last")).toHaveFocus();
  });

  it("goes backwards from the dialog itself to its last control", async () => {
    const user = await openDialog();

    await user.tab({ shift: true });

    expect(button("Last")).toHaveFocus();
  });

  it("returns to what opened the dialog, however it closes", async () => {
    const user = await openDialog();
    await user.keyboard("{Escape}");
    expect(button("Open")).toHaveFocus();

    await user.click(button("Open"));
    await user.click(button("Last"));
    expect(button("Open")).toHaveFocus();
  });

  it("leaves a field the dialog focuses itself alone", () => {
    render(
      <LoginModal
        isOpen
        isVisible
        onClose={vi.fn()}
        username=""
        onUsernameChange={vi.fn()}
        onJoin={vi.fn()}
        connectionStatus={{ connected: true }}
      />,
    );

    expect(screen.getByLabelText("Username")).toHaveFocus();
  });
});
