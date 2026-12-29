import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { useModal } from "@/hooks/useModal";
import ParticipantsDrawer from "./ParticipantsDrawer";

const Page = () => {
  const drawer = useModal();
  return (
    <>
      <button onClick={drawer.open}>People</button>
      <ParticipantsDrawer {...drawer} onClose={drawer.close} />
    </>
  );
};

it("takes keyboard focus while open and gives it back", async () => {
  const user = userEvent.setup();
  render(<Page />);
  const opener = screen.getByRole("button", { name: "People" });
  await user.click(opener);

  const drawer = screen.getByRole("dialog");
  expect(drawer).toHaveFocus();
  await user.tab({ shift: true });
  expect(drawer).toContainElement(document.activeElement as HTMLElement);
  await user.tab();
  expect(
    screen.getByRole("button", { name: "Close participants" }),
  ).toHaveFocus();

  await user.keyboard("{Escape}");
  expect(opener).toHaveFocus();
});
