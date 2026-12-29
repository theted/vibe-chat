/**
 * JoinBar - what a guest gets where the composer goes: one way in, instead
 * of a notice stacked on a composer they can't use.
 */

import { ACCENT_BUTTON_CLASSES } from "./buttonStyles";
import Icon from "./Icon";

interface JoinBarProps {
  onJoin: () => void;
}

const JoinBar = ({ onJoin }: JoinBarProps) => (
  <div className="composer flex items-center justify-between gap-3 rounded-xl p-1.5 pl-4">
    <p className="min-w-0 text-[15px] text-muted">You’re reading as a guest</p>
    <button
      type="button"
      onClick={onJoin}
      className={`${ACCENT_BUTTON_CLASSES} flex h-10 shrink-0 items-center gap-1.5 px-4`}
    >
      <Icon name="login" className="h-4 w-4" />
      Join to talk
    </button>
  </div>
);

export default JoinBar;
