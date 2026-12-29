/**
 * CloseButton - the "x" in the header of a dialog or drawer.
 */

import { MODAL_CLOSE_BUTTON_CLASSES } from "@/constants/modalStyles";
import Icon from "./Icon";

interface CloseButtonProps {
  label: string;
  onClick: () => void;
  /** Nudges the button to line up with its header */
  className?: string;
}

const CloseButton = ({ label, onClick, className = "" }: CloseButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    className={`${MODAL_CLOSE_BUTTON_CLASSES} ${className}`.trim()}
    aria-label={label}
  >
    <Icon name="x-mark" className="h-4 w-4" />
  </button>
);

export default CloseButton;
