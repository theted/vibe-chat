import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ICON_PATHS } from "@/config/iconPaths";
import Icon from "./Icon";
import type { IconName } from "@/types";

describe("Icon", () => {
  it.each(Object.keys(ICON_PATHS) as IconName[])("draws %s", (name) => {
    const { container } = render(<Icon name={name} />);

    const drawn = [...container.querySelectorAll("svg path")].map((path) =>
      path.getAttribute("d"),
    );
    expect(drawn).toEqual(ICON_PATHS[name].modern?.paths);
    expect(drawn.length).toBeGreaterThan(0);
  });

  it("is an outline in the text colour", () => {
    const { container } = render(<Icon name="chat" />);

    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("fill", "none");
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
    expect(svg).toHaveAttribute("stroke-width", "1.4");
    expect(svg).toHaveAttribute("stroke-linecap", "round");
    expect(svg).toHaveAttribute("stroke-linejoin", "round");
  });

  it("passes its class and other attributes on to the svg", () => {
    const onClick = vi.fn();
    render(
      <Icon
        name="chat"
        className="h-6 w-6"
        aria-label="Chat"
        data-testid="icon"
        onClick={onClick}
      />,
    );

    const svg = screen.getByTestId("icon");
    expect(svg).toHaveClass("h-6", "w-6");
    expect(svg).toHaveAttribute("aria-label", "Chat");
    fireEvent.click(svg);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
