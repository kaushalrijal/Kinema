import Image from "next/image";
import Link from "next/link";
import React from "react";
import { PlayGlyph } from "@/components/ui/PlayButton";

interface CardProps {
  href: string;
  Img?: string | null;
  /** Poster chip for the medium. Omit on surfaces that already name it. */
  Type?: React.ReactNode;
  Title: React.ReactNode;
  Year?: React.ReactNode;
  Rating?: React.ReactNode;
  /** Eager-load the poster (first row above the fold). */
  priority?: boolean;
}

const Card: React.FC<CardProps> = ({
  href,
  Img,
  Type,
  Title,
  Year,
  Rating,
  priority = false,
}) => {
  const poster = Img ? `https://image.tmdb.org/t/p/w500${Img}` : null;

  return (
    <Link
      href={href}
      className="group block rounded-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
    >
      {/* The poster is a film cell: hard frame, artwork untouched. */}
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[2px] border-2 border-ink bg-cell transition-colors duration-150 group-hover:border-accent group-focus-visible:border-accent">
        {Type && <span className="badge absolute left-1.5 top-1.5 z-20">{Type}</span>}

        {poster ? (
          <Image
            src={poster}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
            priority={priority}
            unoptimized
          />
        ) : (
          <div className="flex h-full items-center justify-center p-4 text-center text-sm text-ink-2">
            No poster
          </div>
        )}

        {/* Play affordance — the whole card is the link, so this is a
            visual cue only, never a second control. */}
        <div className="absolute inset-0 z-10 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-[2px] border-2 border-accent bg-accent text-on-accent">
            <PlayGlyph className="h-7 w-7" />
          </span>
        </div>
      </div>

      {/* Caption under the cell: hierarchy by weight, not decoration. */}
      <div className="pt-2.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink group-hover:underline decoration-2 underline-offset-2">
          {Title}
        </h3>
        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-2">
          <span>{Year}</span>
          {Rating && (
            <span className="flex shrink-0 items-center gap-1 font-semibold text-ink">
              <span aria-hidden="true">★</span>
              {Rating}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
};

export default Card;
