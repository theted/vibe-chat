import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import LoginModal from "./LoginModal";

const renderLogin = () => {
  const onJoin = vi.fn();
  const onClose = vi.fn();
  const Login = () => {
    const [username, setUsername] = useState("");
    return (
      <LoginModal
        isOpen
        isVisible
        onClose={onClose}
        username={username}
        onUsernameChange={setUsername}
        onJoin={onJoin}
        connectionStatus={{ connected: true }}
      />
    );
  };
  render(<Login />);
  return { onJoin, onClose, input: screen.getByLabelText("Username") };
};

it("takes a name with spaces and accents", async () => {
  const { onJoin, input } = renderLogin();
  await userEvent.type(input, "Åsa Öberg{Enter}");
  expect(onJoin).toHaveBeenCalledOnce();
});

it("says what a name may hold, and stays open", async () => {
  const { onJoin, onClose, input } = renderLogin();
  await userEvent.type(input, "ada@home{Enter}");

  expect(screen.getByRole("alert")).toHaveTextContent("Use letters, numbers");
  expect(input).toBeInvalid();
  expect(onJoin).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();

  await userEvent.clear(input);
  await userEvent.type(input, "ada");
  expect(screen.queryByRole("alert")).toBeNull();
});
