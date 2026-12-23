import type { Metadata } from "next";
import Link from "next/link";
import Card from "@/components/ui/cards/card";
import Notice from "@/components/ui/feedback/Notice";
import Pagination from "@/components/ui/Pagination";
import { getLatestShows } from "@/utils/request";
import type { Show } from "@/types";

export const metadata: Metadata = {
  title: "Latest shows - Kinema",
  description:
    "The newest show premieres on Kinema, sorted by first air date and updated throughout the day.",
};

const MAX_PAGE = 500;

function parsePage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw || "1", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, MAX_PAGE);
}

export default async function ShowsPage({
  searchParams,
}: {
  searchParams?: { page?: string | string[] };
}) {
  const page = parsePage(searchParams?.page);
  let series: Show[] = [];
  let totalPages = 1;
  let failed = false;

  try {
    const data = await getLatestShows(page);
    series = data.results;
    totalPages = data.totalPages;
  } catch (error) {
    console.error("Error fetching latest shows:", error);
    failed = true;
  }

  const retryHref = page > 1 ? `/shows?page=${page}` : "/shows";

  return (
    <div className="container min-h-screen space-y-8 py-12">
      <header className="space-y-3">
        <h1 className="page-title">Latest shows</h1>
        <p className="max-w-xl text-sm text-ink-2 sm:text-base">
          Newly premiered series, newest first.
        </p>
      </header>

      {failed ? (
        <Notice
          title="We couldn’t load the shows"
          body="Check your connection, then try again."
          action={
            // A plain anchor forces a fresh server request rather than a
            // client-side retry against the same failed cache entry.
            <a href={retryHref} className="btn-primary">
              Try again
            </a>
          }
        />
      ) : series.length === 0 && page > totalPages ? (
        <Notice
          title="That reel ran out"
          body="This page is past the newest premieres we have."
          action={
            <Link href="/shows" className="btn-primary">
              Back to page 1
            </Link>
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
          <h2 className="sr-only">Latest shows list, page {page}</h2>
          <div className="poster-grid">
            {series.map((data, index) => (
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
                priority={index < 5}
              />
            ))}
          </div>
          <Pagination
            basePath="/shows"
            currentPage={page}
            totalPages={totalPages}
          />
        </>
      )}
    </div>
  );
}
