"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getPopularSeries } from "@/utils/request";
import Card from "@/components/ui/cards/card";
import SkeletonCard from "@/components/ui/cards/SkeletonCard";
import Notice from "@/components/ui/feedback/Notice";
import { Show } from "@/types";

export default function ShowsPage() {
  const [series, setSeries] = useState<Show[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const fetchSeries = useCallback(async () => {
    try {
      setLoading(true);
      setError(false);
      const popularSeries = await getPopularSeries();
      setSeries(popularSeries);
    } catch (err) {
      console.error("Error fetching shows:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSeries();
  }, [fetchSeries, attempt]);

  return (
    <div className="container min-h-screen space-y-8 py-12">
      <h1 className="page-title">Popular shows</h1>

      {loading ? (
        <div className="poster-grid">
          {Array.from({ length: 20 }).map((_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
      ) : error ? (
        <Notice
          title="We couldn’t load the shows"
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
      ) : series.length === 0 ? (
        <Notice
          title="No shows here yet"
          body="The catalogue came back empty. Browse what’s popular instead, or search for something specific."
          action={
            <Link href="/" className="btn-primary">
              Browse popular
            </Link>
          }
        />
      ) : (
        <>
          <h2 className="sr-only">Popular shows list</h2>
          <div className="poster-grid">
            {series.map((data) => (
              <Card
                key={data.id}
                href={`/watch/series/${data.id}`}
                Img={data.poster_path}
                Title={data.name}
                Year={
                  data.first_air_date
                    ? new Date(data.first_air_date).getFullYear()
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
