/**
 * Icon - one of the line-drawn glyphs in config/iconPaths, in the text colour
 * and sized by its class.
 */

import type { SVGProps } from "react";
import { ICON_PATHS, DEFAULT_ICON_VARIANT } from "@/config/iconPaths";
import type { IconName } from "@/types";

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
}

const Icon = ({ name, ...svgProps }: IconProps) => {
  const glyph = ICON_PATHS[name][DEFAULT_ICON_VARIANT];
  if (!glyph) return null;

  return (
    <svg
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      strokeWidth={glyph.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...svgProps}
    >
      {glyph.paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
};

export default Icon;
