"use client";

import React, { useCallback, useEffect, useState } from "react";
import Card from "@/components/ui/cards/card";
import SkeletonCard from "@/components/ui/cards/SkeletonCard";
import Notice from "@/components/ui/feedback/Notice";
import { getTopRatedMovies, getTopRatedSeries } from "@/utils/request";
import { Movie, Show } from "@/types";

export default function CardGrid() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [series, setSeries] = useState<Show[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const fetchContent = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(false);
      const [moviesData, seriesData] = await Promise.all([
        getTopRatedMovies(),
        getTopRatedSeries(),
      ]);

      if (!Array.isArray(moviesData) || !Array.isArray(seriesData)) {
        throw new Error("Unexpected response");
      }

      setMovies(moviesData);
      setSeries(seriesData);
    } catch (err) {
      console.error("Error fetching content:", err);
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContent();
  }, [fetchContent, attempt]);

  if (isLoading) {
    return (
      <div className="space-y-16">
        {[0, 1].map((section) => (
          <section key={section} className="space-y-6">
            <div className="h-6 w-48 animate-pulse bg-ink/15" />
            <div className="poster-grid">
              {Array.from({ length: 10 }).map((_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Notice
        title="We couldn’t load the top-rated list"
        body="Check your connection, then try again."
        action={
          <button
            type="button"
            onClick={() => setAttempt((a) => a + 1)}
            className="btn-primary"
          >
            Try again
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-16">
      <section className="space-y-6">
        <h2 className="section-title">Top rated movies</h2>
        <div className="poster-grid">
          {movies.map((movie) => (
            <Card
              key={movie.id}
              href={`/watch/movie/${movie.id}`}
              Img={movie.poster_path}
              Title={movie.title}
              Year={
                movie.release_date
                  ? new Date(movie.release_date).getFullYear()
                  : undefined
              }
              Rating={
                movie.vote_average > 0
                  ? movie.vote_average.toFixed(1)
                  : undefined
              }
            />
          ))}
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="section-title">Top rated shows</h2>
        <div className="poster-grid">
          {series.map((show) => (
            <Card
              key={show.id}
              href={`/watch/series/${show.id}`}
              Img={show.poster_path}
              Title={show.name}
              Year={
                show.first_air_date
                  ? new Date(show.first_air_date).getFullYear()
                  : undefined
              }
              Rating={
                show.vote_average > 0
                  ? show.vote_average.toFixed(1)
                  : undefined
              }
            />
          ))}
        </div>
      </section>
    </div>
  );
}
