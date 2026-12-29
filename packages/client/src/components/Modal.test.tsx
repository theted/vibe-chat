import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
