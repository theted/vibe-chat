import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COLLAPSE_ABOVE_PX } from "@/constants/chat";
import { UnfoldContext } from "@/context/UnfoldContext";
import CollapsibleBody from "./CollapsibleBody";

const withHeight = (height: number) =>
  vi
    .spyOn(HTMLElement.prototype, "offsetHeight", "get")
    .mockReturnValue(height);

describe("CollapsibleBody", () => {
  afterEach(() => vi.restoreAllMocks());

  it("folds a long answer and opens it on request", () => {
    withHeight(COLLAPSE_ABOVE_PX + 1);
    const { container } = render(<CollapsibleBody>text</CollapsibleBody>);

    const toggle = screen.getByRole("button", {
      name: "Show the whole answer",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);

    expect(container.querySelector(".folded-body")).toBeNull();
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("opens when something inside it takes focus", () => {
    withHeight(COLLAPSE_ABOVE_PX + 1);
    const { container } = render(
      <CollapsibleBody>
        <a href="https://example.com">link</a>
      </CollapsibleBody>,
    );

    fireEvent.focus(screen.getByRole("link"));

    expect(container.querySelector(".folded-body")).toBeNull();
  });

  it("leaves a short answer alone", () => {
    withHeight(200);
    render(<CollapsibleBody>text</CollapsibleBody>);

    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says so once it has opened, not while folded", () => {
    withHeight(COLLAPSE_ABOVE_PX + 1);
    const onUnfold = vi.fn();
    render(
      <UnfoldContext.Provider value={onUnfold}>
        <CollapsibleBody>text</CollapsibleBody>
      </UnfoldContext.Provider>,
    );
    expect(onUnfold).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button"));

    expect(onUnfold).toHaveBeenCalledOnce();
  });
});
