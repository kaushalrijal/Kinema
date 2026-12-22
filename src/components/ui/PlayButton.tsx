import React from "react";

/** The play glyph, shared by the hero, the player and the poster cards. */
export const PlayGlyph: React.FC<{ className?: string }> = ({
  className = "h-8 w-8",
}) => (
  <svg
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
    />
  </svg>
);

interface PlayButtonProps {
  onClick?: () => void;
  /** Names the outcome, not the gesture: "Play Avengers: Endgame". */
  label?: string;
}

const PlayButton: React.FC<PlayButtonProps> = ({ onClick, label = "Play" }) => (
  <div className="absolute inset-0 z-20 flex items-center justify-center">
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-16 w-16 items-center justify-center rounded-[2px] border-2 border-accent bg-accent text-on-accent transition-colors hover:bg-accent-strong hover:border-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
    >
      <PlayGlyph className="h-9 w-9" />
    </button>
  </div>
);

export default PlayButton;
