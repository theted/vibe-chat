/**
 * Modal - the shell every centred dialog shares: a dimmed backdrop that
 * closes it, and the panel, which fades in and out. Open state, the exit
 * delay and Escape live in useModal; pass its values straight through.
 * Keyboard focus is useDialogFocus's.
 */

import { useRef, type ReactNode } from "react";
import {
  MODAL_BACKDROP_CLASSES,
  MODAL_PANEL_CLASSES,
  modalPanelState,
} from "@/constants/modalStyles";
import { useDialogFocus } from "@/hooks/useDialogFocus";

interface ModalProps {
  isOpen: boolean;
  /** Still true while the panel fades out after closing */
  isVisible: boolean;
  onClose: () => void;
  /** The dialog's accessible name */
  label: string;
  /** What clicking the backdrop does, for assistive tech */
  backdropLabel: string;
  /** Size, padding and layout of the panel */
  className: string;
  children: ReactNode;
}

const Modal = ({
  isOpen,
  isVisible,
  onClose,
  label,
  backdropLabel,
  className,
  children,
}: ModalProps) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, isOpen && isVisible);

  if (!isVisible) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
        isOpen ? "pointer-events-auto" : "pointer-events-none"
      }`}
    >
      <div
        className={`${MODAL_BACKDROP_CLASSES} ${isOpen ? "opacity-100" : "opacity-0"}`}
        role="button"
        tabIndex={-1}
        aria-label={backdropLabel}
        onClick={onClose}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") onClose();
        }}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-hidden={!isOpen}
        className={`outline-none ${MODAL_PANEL_CLASSES} ${className} ${modalPanelState(isOpen)}`}
      >
        {children}
      </div>
    </div>
  );
};

export default Modal;
