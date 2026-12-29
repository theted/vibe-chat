/**
 * Spinner - a few bars in different voice colours rising in turn, like
 * people taking turns in the room. Marks who is typing.
 */

import type { CSSProperties } from "react";

const BAR_COUNT = 3;

interface SpinnerProps {
  /** Bars cycle through these: one voice, or everyone currently typing */
  hues: readonly number[];
  label?: string;
}

const Spinner = ({ hues, label }: SpinnerProps) => (
  <span
    className="voice-bars"
    role={label ? "status" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    {Array.from({ length: BAR_COUNT }, (_, index) => (
      <span
        key={index}
        style={
          {
            "--bar-index": index,
            "--voice-h": hues[index % hues.length],
          } as CSSProperties
        }
      />
    ))}
  </span>
);

export default Spinner;
