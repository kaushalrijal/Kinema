import React from "react";
import SkeletonCard from "@/components/ui/cards/SkeletonCard";

/** Same skeleton language as the page itself, so navigation never flashes. */
export default function Loading() {
  return (
    <div className="container space-y-8 py-12">
      <div className="h-9 w-64 animate-pulse bg-ink/15" />
      <div className="poster-grid">
        {Array.from({ length: 20 }).map((_, index) => (
          <SkeletonCard key={index} />
        ))}
      </div>
    </div>
  );
}
