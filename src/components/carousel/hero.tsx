"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { getTrendingMovies } from "@/utils/request";
import HeroSkeleton from "./HeroSkeleton";
import { PlayGlyph } from "@/components/ui/PlayButton";

export default function Hero() {
  const [featured, setFeatured] = useState<any>(null);

  useEffect(() => {
    const fetchFeatured = async () => {
      const movies = await getTrendingMovies();
      if (movies && movies.length > 0) {
        const randomIndex = Math.floor(Math.random() * movies.length);
        setFeatured(movies[randomIndex]);
      }
    };
    fetchFeatured();
  }, []);

  if (!featured) return <HeroSkeleton />;

  const year = featured.release_date
    ? new Date(featured.release_date).getFullYear()
    : null;
  const rating =
    typeof featured.vote_average === "number" && featured.vote_average > 0
      ? featured.vote_average.toFixed(1)
      : null;

  return (
    <section className="relative w-full">
      {/* The still: full-bleed and bright. No scrim — artwork does the talking. */}
      {/* (The navbar's sprocket rail already draws the strip's top edge.) */}
      <div className="relative h-[clamp(240px,40vh,400px)] w-full overflow-hidden bg-ink md:h-[clamp(380px,56vh,580px)]">
        {featured.backdrop_path && (
          <Image
            src={`https://image.tmdb.org/t/p/original${featured.backdrop_path}`}
            alt=""
            fill
            className="object-cover object-center"
            priority
            unoptimized
          />
        )}
      </div>

      {/* Caption cell: sits below the still on small screens, pulled up over
          its bottom-left corner on desktop. Solid ground, so the type never
          competes with the artwork behind it. */}
      <div className="container relative z-10 md:-mt-24 lg:-mt-32">
        <div className="max-w-2xl rounded-[2px] border-2 border-ink bg-cell p-5 md:p-7">
          <h1 className="font-display text-[clamp(1.6rem,3.4vw,2.75rem)] uppercase leading-[0.95] tracking-[-0.01em] text-balance text-ink">
            {featured.title}
          </h1>

          {/* Meta: what it is, when it came out, how it rated */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="badge">Movie</span>
            {year && <span className="badge">{year}</span>}
            {rating && <span className="badge">★ {rating}</span>}
          </div>

          {featured.overview && (
            <p className="mt-3 line-clamp-3 max-w-[65ch] text-sm leading-relaxed text-ink-2 md:text-base">
              {featured.overview}
            </p>
          )}

          <div className="mt-5">
            <Link
              href={`/watch/movie/${featured.id}`}
              className="btn-primary"
            >
              <PlayGlyph className="h-5 w-5" />
              Watch now
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom sprocket rail — the frame closes. */}
      <div className="rail mt-6 md:mt-8" aria-hidden="true" />
    </section>
  );
}
