import React from "react";

/** Mirrors the real hero: rails, still, caption cell — so nothing jumps. */
const HeroSkeleton = () => {
  return (
    <section className="relative w-full animate-pulse" aria-hidden="true">
      <div className="h-[clamp(240px,40vh,400px)] w-full bg-ink/10 md:h-[clamp(380px,56vh,580px)]" />

      <div className="container relative z-10 md:-mt-24 lg:-mt-32">
        <div className="max-w-2xl space-y-4 rounded-[2px] border-2 border-ink bg-cell p-5 md:p-7">
          <div className="h-3 w-28 bg-ink/20" />
          <div className="h-9 w-3/4 bg-ink/20" />
          <div className="flex gap-2">
            <div className="h-6 w-16 bg-ink/20" />
            <div className="h-6 w-14 bg-ink/20" />
            <div className="h-6 w-16 bg-ink/20" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-full bg-ink/15" />
            <div className="h-3.5 w-5/6 bg-ink/15" />
            <div className="h-3.5 w-4/6 bg-ink/15" />
          </div>
          <div className="h-10 w-36 bg-ink/20" />
        </div>
      </div>

      <div className="rail mt-6 md:mt-8" />
    </section>
  );
};

export default HeroSkeleton;
