import React from "react";

/** Mirrors the real card's box exactly, so nothing shifts when data lands. */
const SkeletonCard: React.FC = () => (
  <div className="animate-pulse">
    <div className="aspect-[2/3] w-full rounded-[2px] border-2 border-ink bg-ink/10" />
    <div className="space-y-2 pt-2.5">
      <div className="h-3.5 w-3/4 bg-ink/15" />
      <div className="h-3 w-1/2 bg-ink/10" />
    </div>
  </div>
);

export default SkeletonCard;
