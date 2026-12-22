import Link from "next/link";
import React from "react";

const Recomm = (props: { results: any[]; setSearch: (value: string) => void }) => {
  return (
    <div className="w-full">
      <div className="flex flex-col">
        {props.results.map((result) => {
          return (
            <Link
              href={`/watch/${
                result.media_type == "movie" ? "movie" : "series"
              }/${result.id}`}
              key={result.id}
              onClick={() => props.setSearch("")}
              className="border-b border-ink/10 last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              <div className="flex w-full items-center justify-between gap-3 px-3 py-2 text-xs transition-colors hover:bg-ink hover:text-paper">
                <span className="truncate font-semibold">
                  {result.media_type == "movie" ? result.title : result.name}
                </span>
                <span className="shrink-0 tabular-nums opacity-70">
                  {result.media_type == "movie"
                    ? result.release_date?.slice(0, 4)
                    : result.first_air_date?.slice(0, 4)}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

export default Recomm;
