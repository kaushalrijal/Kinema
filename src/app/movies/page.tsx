"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getPopularMovies } from "@/utils/request";
import Card from "@/components/ui/cards/card";
import SkeletonCard from "@/components/ui/cards/SkeletonCard";
import Notice from "@/components/ui/feedback/Notice";
import { Movie } from "@/types";

export default function MoviesPage() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const fetchMovies = useCallback(async () => {
    try {
      setLoading(true);
      setError(false);
      const popularMovies = await getPopularMovies();
      setMovies(popularMovies);
    } catch (err) {
      console.error("Error fetching movies:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies, attempt]);

  return (
    <div className="container min-h-screen space-y-8 py-12">
      <h1 className="page-title">Popular movies</h1>

      {loading ? (
        <div className="poster-grid">
          {Array.from({ length: 20 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : error ? (
        <Notice
          title="We couldn’t load the movies"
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
      ) : movies.length === 0 ? (
        <Notice
          title="No movies to show yet"
          body="The catalogue came back empty. Browse what’s popular instead, or search for something specific."
          action={
            <Link href="/" className="btn-primary">
              Browse popular
            </Link>
          }
        />
      ) : (
        <>
          <h2 className="sr-only">Popular movies list</h2>
          <div className="poster-grid">
            {movies.map((data) => (
              <Card
                key={data.id}
                href={`/watch/movie/${data.id}`}
                Img={data.poster_path}
                Title={data.title}
                Year={
                  data.release_date
                    ? new Date(data.release_date).getFullYear()
                    : undefined
                }
                Rating={
                  data.vote_average > 0
                    ? data.vote_average.toFixed(1)
                    : undefined
                }
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
