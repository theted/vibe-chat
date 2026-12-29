/**
 * LoginModal Component - Username entry dialog for joining chat
 */

import {
  USERNAME_MAX_LENGTH,
  USERNAME_RULE,
  isValidUsername,
  normalizeUsername,
} from "@ai-chat/ai-configs";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { MODAL_TITLE_CLASSES } from "@/constants/modalStyles";
import {
  ACCENT_BUTTON_CLASSES,
  ACCENT_BUTTON_DISABLED_CLASSES,
} from "./buttonStyles";
import CloseButton from "./CloseButton";
import Modal from "./Modal";
import type { ConnectionStatus } from "@/types";

interface LoginModalProps {
  isOpen: boolean;
  isVisible: boolean;
  onClose: () => void;
  username: string;
  onUsernameChange: (value: string) => void;
  onJoin: (event: FormEvent<HTMLFormElement>) => void;
  connectionStatus: ConnectionStatus;
}

const LoginModal = ({
  isOpen,
  isVisible,
  onClose,
  username,
  onUsernameChange,
  onJoin,
  connectionStatus,
}: LoginModalProps) => {
  const loginInputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [isRefused, setIsRefused] = useState(false);

  useEffect(() => {
    if (isOpen && isVisible) {
      loginInputRef.current?.focus();
    }
  }, [isOpen, isVisible]);

  const handleLoginSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidUsername(normalizeUsername(username))) {
      setIsRefused(true);
      loginInputRef.current?.focus();
      return;
    }
    onJoin(event);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      isVisible={isVisible}
      onClose={onClose}
      label="Set your username"
      backdropLabel="Close login dialog"
      className="max-w-sm p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className={MODAL_TITLE_CLASSES}>Pick a name</h2>
        <CloseButton
          label="Close login dialog"
          onClick={onClose}
          className="-mr-2 -mt-1"
        />
      </div>
      <p className="mt-1 text-sm text-muted">
        It’s how people and models in the room will address you. We’ll remember
        it on this device.
      </p>
      <form onSubmit={handleLoginSubmit} className="mt-5 space-y-3">
        <input
          ref={loginInputRef}
          type="text"
          value={username}
          onChange={(event) => {
            setIsRefused(false);
            onUsernameChange(event.target.value);
          }}
          placeholder="e.g. Ada L"
          aria-label="Username"
          aria-invalid={isRefused}
          aria-describedby={isRefused ? errorId : undefined}
          maxLength={USERNAME_MAX_LENGTH}
          className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-[15px] text-fg placeholder:text-faint focus:border-accent focus:ring-0"
          required
        />
        {isRefused && (
          <p id={errorId} role="alert" className="text-sm text-danger">
            {USERNAME_RULE}
          </p>
        )}
        <button
          type="submit"
          disabled={!connectionStatus.connected || !username.trim()}
          className={`${ACCENT_BUTTON_CLASSES} ${ACCENT_BUTTON_DISABLED_CLASSES} w-full px-4 py-2.5`}
        >
          {connectionStatus.connected ? "Join chat" : "Waiting for server"}
        </button>
      </form>
    </Modal>
  );
};

export default LoginModal;
