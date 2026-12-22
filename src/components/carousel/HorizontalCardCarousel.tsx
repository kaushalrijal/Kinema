"use client";

import React, { useRef, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { SearchResult } from "@/types";

interface HorizontalCardCarouselProps {
  title: string;
  items: SearchResult[];
}

const HorizontalCardCarousel: React.FC<HorizontalCardCarouselProps> = ({
  title,
  items,
}) => {
  // Scroll indicator: only when the row can actually scroll, and only while
  // there is more to the right.
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showIndicator, setShowIndicator] = useState(false);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const checkScroll = () => {
      setShowIndicator(el.scrollWidth > el.clientWidth);
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 8);
    };
    checkScroll();
    el.addEventListener("scroll", checkScroll);
    window.addEventListener("resize", checkScroll);
    return () => {
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [items]);

  return (
    <div className="relative space-y-5">
      <h2 className="section-title">{title}</h2>
      <div className="relative">
        <div
          ref={scrollRef}
          className="hide-scrollbar -mx-3 flex gap-4 overflow-x-auto px-3 pb-2"
        >
          {items.map((item, index) => {
            const year =
              item.release_date || item.first_air_date
                ? new Date(
                    (item.release_date || item.first_air_date) as string
                  ).getFullYear()
                : null;
            const rating =
              typeof item.vote_average === "number" && item.vote_average > 0
                ? item.vote_average.toFixed(1)
                : null;

            return (
              <Link
                href={`/watch/${item.media_type === "movie" ? "movie" : "series"}/${item.id}`}
                key={item.id}
                className="group block w-48 flex-shrink-0 rounded-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:w-56 md:w-64"
              >
                {/* Film cell: bright still, hard frame, caption underneath. */}
                <div className="relative aspect-video w-full overflow-hidden rounded-[2px] border-2 border-ink bg-cell transition-colors duration-150 group-hover:border-accent group-focus-visible:border-accent">
                  <Image
                    src={`https://image.tmdb.org/t/p/w500${item.backdrop_path}`}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="(max-width: 640px) 192px, (max-width: 768px) 224px, 256px"
                    priority={index < 3}
                    unoptimized
                  />
                  <span className="badge absolute left-1.5 top-1.5 z-10">
                    {item.media_type === "movie" ? "Movie" : "Show"}
                  </span>
                </div>

                <div className="pt-2">
                  <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:underline decoration-2 underline-offset-2">
                    {item.title || item.name}
                  </h3>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-2">
                    {year && <span>{year}</span>}
                    {rating && (
                      <span className="font-semibold text-ink">★ {rating}</span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {showIndicator && !atEnd && (
          <div className="pointer-events-none absolute bottom-10 right-0 top-0 flex w-16 items-center justify-end">
            <div className="h-full w-full bg-gradient-to-l from-paper to-transparent" />
            <div className="absolute right-1 top-1/2 -translate-y-1/2 text-ink">
              <div className="scroll-hint">
                <svg
                  width="28"
                  height="28"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HorizontalCardCarousel;
