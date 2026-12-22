"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import Card from "@/components/ui/cards/card";
import Notice from "@/components/ui/feedback/Notice";
import SearchFilters, { FilterState } from "./filters";
import { SearchResult } from "@/types";

interface SearchPageProps {
  movies: SearchResult[];
  series: SearchResult[];
  searchQuery: string;
}

export default function SearchPage({
  movies,
  series,
  searchQuery,
}: SearchPageProps) {
  const [filteredMovies, setFilteredMovies] = useState<SearchResult[]>(movies);
  const [filteredSeries, setFilteredSeries] = useState<SearchResult[]>(series);

  useEffect(() => {
    setFilteredMovies(movies);
    setFilteredSeries(series);
  }, [movies, series]);

  const applyFilter = useCallback(
    (filter: FilterState) => {
      let sortedMovies = [...movies];
      let sortedSeries = [...series];

      if (filter.genre) {
        sortedMovies = sortedMovies.filter((m) =>
          m.genre_ids?.includes(filter.genre as number)
        );
        sortedSeries = sortedSeries.filter((s) =>
          s.genre_ids?.includes(filter.genre as number)
        );
      }

      if (filter.country) {
        sortedMovies = sortedMovies.filter((m) =>
          m.origin_country?.includes(filter.country as string)
        );
        sortedSeries = sortedSeries.filter((s) =>
          s.origin_country?.includes(filter.country as string)
        );
      }

      if (filter.language) {
        sortedMovies = sortedMovies.filter(
          (m) => m.original_language === filter.language
        );
        sortedSeries = sortedSeries.filter(
          (s) => s.original_language === filter.language
        );
      }

      const byDate = (a: SearchResult, b: SearchResult, field: string) => {
        const dateA = (a as any)[field] ? new Date((a as any)[field]).getTime() : 0;
        const dateB = (b as any)[field] ? new Date((b as any)[field]).getTime() : 0;
        return dateB - dateA;
      };

      switch (filter.sort) {
        case "Release Date":
          sortedMovies.sort((a, b) => byDate(a, b, "release_date"));
          sortedSeries.sort((a, b) => byDate(a, b, "first_air_date"));
          break;
        case "Popularity":
          sortedMovies.sort((a, b) => b.popularity - a.popularity);
          sortedSeries.sort((a, b) => b.popularity - a.popularity);
          break;
        case "Ratings":
          sortedMovies.sort((a, b) => b.vote_average - a.vote_average);
          sortedSeries.sort((a, b) => b.vote_average - a.vote_average);
          break;
        case "A-Z":
          sortedMovies.sort((a, b) =>
            (a.title || "").localeCompare(b.title || "")
          );
          sortedSeries.sort((a, b) =>
            (a.name || "").localeCompare(b.name || "")
          );
          break;
        case "Z-A":
          sortedMovies.sort((a, b) =>
            (b.title || "").localeCompare(a.title || "")
          );
          sortedSeries.sort((a, b) =>
            (b.name || "").localeCompare(a.name || "")
          );
          break;
        default:
          break;
      }

      setFilteredMovies(sortedMovies);
      setFilteredSeries(sortedSeries);
    },
    [movies, series]
  );

  const hasResults = filteredMovies.length > 0 || filteredSeries.length > 0;

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title min-w-0">
          Results for <span className="break-words">“{searchQuery}”</span>
        </h1>
        <SearchFilters onApply={applyFilter} />
      </div>

      {!hasResults && (
        <Notice
          title={`Nothing matched “${searchQuery}”`}
          body="Check the spelling, or try a shorter title."
          action={
            <Link href="/" className="btn-primary">
              Browse popular
            </Link>
          }
        />
      )}

      {filteredMovies.length > 0 && (
        <section className="space-y-6">
          <h2 className="section-title">Movies</h2>
          <div className="poster-grid">
            {filteredMovies.map((item) => (
              <Card
                key={`movie-${item.id}`}
                href={`/watch/movie/${item.id}`}
                Img={item.poster_path}
                Title={item.title || "Untitled"}
                Year={
                  item.release_date
                    ? new Date(item.release_date).getFullYear()
                    : undefined
                }
                Rating={
                  item.vote_average > 0
                    ? item.vote_average.toFixed(1)
                    : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {filteredSeries.length > 0 && (
        <section className="space-y-6">
          <h2 className="section-title">Shows</h2>
          <div className="poster-grid">
            {filteredSeries.map((item) => (
              <Card
                key={`show-${item.id}`}
                href={`/watch/series/${item.id}`}
                Img={item.poster_path}
                Title={item.name || "Untitled"}
                Year={
                  item.first_air_date
                    ? new Date(item.first_air_date).getFullYear()
                    : undefined
                }
                Rating={
                  item.vote_average > 0
                    ? item.vote_average.toFixed(1)
                    : undefined
                }
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
