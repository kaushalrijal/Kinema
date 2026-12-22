import React from "react";

const MARK = "/K/kinema-mark.png";

/**
 * The Kinema film-strip mark.
 *
 * One white-on-transparent artwork, tinted through a CSS mask with
 * `currentColor`, so it always matches the text colour of whatever it sits
 * in — light theme, dark theme, over a border — with no second asset and no
 * theme swap to flash on load. Decorative: pair it with an accessible name
 * on the parent link or heading.
 */
const Logo: React.FC<{ className?: string }> = ({ className = "" }) => (
  <span
    aria-hidden="true"
    className={`block bg-current ${className}`}
    style={{
      WebkitMaskImage: `url(${MARK})`,
      maskImage: `url(${MARK})`,
      WebkitMaskSize: "contain",
      maskSize: "contain",
      WebkitMaskRepeat: "no-repeat",
      maskRepeat: "no-repeat",
      WebkitMaskPosition: "center",
      maskPosition: "center",
    }}
  />
);

export default Logo;
