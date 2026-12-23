import type { Metadata } from "next";
import Link from "next/link";
import Card from "@/components/ui/cards/card";
import Notice from "@/components/ui/feedback/Notice";
import Pagination from "@/components/ui/Pagination";
import { getLatestMovies } from "@/utils/request";
import type { Movie } from "@/types";

export const metadata: Metadata = {
  title: "Latest movies - Kinema",
  description:
    "The newest movie releases on Kinema, sorted by release date and updated throughout the day.",
};

const MAX_PAGE = 500;

function parsePage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw || "1", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, MAX_PAGE);
}

export default async function MoviesPage({
  searchParams,
}: {
  searchParams?: { page?: string | string[] };
}) {
  const page = parsePage(searchParams?.page);
  let movies: Movie[] = [];
  let totalPages = 1;
  let failed = false;

  try {
    const data = await getLatestMovies(page);
    movies = data.results;
    totalPages = data.totalPages;
  } catch (error) {
    console.error("Error fetching latest movies:", error);
    failed = true;
  }

  const retryHref = page > 1 ? `/movies?page=${page}` : "/movies";

  return (
    <div className="container min-h-screen space-y-8 py-12">
      <header className="space-y-3">
        <h1 className="page-title">Latest movies</h1>
        <p className="max-w-xl text-sm text-ink-2 sm:text-base">
          Fresh releases, newest first.
        </p>
      </header>

      {failed ? (
        <Notice
          title="We couldn’t load the movies"
          body="Check your connection, then try again."
          action={
            // A plain anchor forces a fresh server request rather than a
            // client-side retry against the same failed cache entry.
            <a href={retryHref} className="btn-primary">
              Try again
            </a>
          }
        />
      ) : movies.length === 0 && page > totalPages ? (
        <Notice
          title="That reel ran out"
          body="This page is past the newest releases we have."
          action={
            <Link href="/movies" className="btn-primary">
              Back to page 1
            </Link>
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
          <h2 className="sr-only">Latest movies list, page {page}</h2>
          <div className="poster-grid">
            {movies.map((data, index) => (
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
                priority={index < 5}
              />
            ))}
          </div>
          <Pagination
            basePath="/movies"
            currentPage={page}
            totalPages={totalPages}
          />
        </>
      )}
    </div>
  );
}
