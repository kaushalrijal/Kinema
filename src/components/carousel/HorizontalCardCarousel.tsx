"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { SearchResult } from "@/types";

interface HorizontalCardCarouselProps {
  title: string;
  items: SearchResult[];
}

const arrowButton =
  "absolute top-[calc(50%-2rem)] z-20 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[2px] border-2 border-ink bg-cell text-ink shadow-[3px_3px_0_0_rgba(0,0,0,0.35)] transition-colors duration-150 hover:border-accent hover:bg-accent hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper sm:h-10 sm:w-10";

const HorizontalCardCarousel: React.FC<HorizontalCardCarouselProps> = ({
  title,
  items,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    checkScroll();
    el.addEventListener("scroll", checkScroll, { passive: true });
    const observer = new ResizeObserver(checkScroll);
    observer.observe(el);
    window.addEventListener("resize", checkScroll);
    return () => {
      el.removeEventListener("scroll", checkScroll);
      observer.disconnect();
      window.removeEventListener("resize", checkScroll);
    };
  }, [checkScroll, items]);

  const scrollByPage = useCallback((direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const cardWidth = firstCard?.getBoundingClientRect().width ?? 256;
    const gap =
      Number.parseFloat(getComputedStyle(el).columnGap || "") || 16;
    const step = cardWidth + gap;
    const visible = Math.max(1, Math.floor((el.clientWidth + gap) / step));
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    el.scrollBy({
      left: direction * visible * step,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, []);

  return (
    <div className="relative space-y-5">
      <h2 className="section-title">{title}</h2>
      <div className="relative">
        <div
          ref={scrollRef}
          className="hide-scrollbar flex gap-4 overflow-x-auto pb-2"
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

        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-paper to-transparent"
          />
        )}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-paper to-transparent"
          />
        )}

        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByPage(-1)}
            aria-label="Previous titles"
            className={`${arrowButton} left-2`}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
        )}
        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByPage(1)}
            aria-label="Next titles"
            className={`${arrowButton} right-2`}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};

export default HorizontalCardCarousel;
