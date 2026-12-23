import React from "react";
import { getSeriesDetails, getSimilarSeries } from "@/utils/request";

import { Metadata } from "next";
import Link from "next/link";
import Notice from "@/components/ui/feedback/Notice";
import SeriesDetailClient from "./SeriesDetailClient";

// List of unavailable series (consider moving this to a config or env var)
const UNAVAILABLE_SERIES: number[] = [/* add unavailable series IDs here if any */];

export async function generateMetadata({
  params,
}: {
  params: { id: string };
}): Promise<Metadata> {
  // Check if series is unavailable first
  if (UNAVAILABLE_SERIES.includes(Number(params.id))) {
    return {
      title: "Content Not Available - Kinema",
      description: "This content is currently not available on Kinema",
    };
  }

  const series = await getSeriesDetails(Number(params.id));

  if (!series) {
    return {
      title: "Series Not Found - Kinema",
      description: "Details for this series could not be loaded.",
    };
  }

  const { name, first_air_date } = series;
  const year = first_air_date ? new Date(first_air_date).getFullYear() : "";
  const pageTitle = `Watch ${name} (${year}) - Kinema`;
  const pageDescription = `${name} series stream, ${name} online series download, watch ${name} online, ${name} watch online, ${name} free download, ${name} online streaming, kinema, kinematv, kinema tv, kinema hd, kinematv hd, watch ${name} show online`;

  const openGraph = {
    type: "website",
    url: `https://kinematv.vercel.app/watch/series/${params.id}`,
    images: [
      {
        url: series.backdrop_path ? `https://image.tmdb.org/t/p/original/${series.backdrop_path}` : series.poster_path ? `https://image.tmdb.org/t/p/original/${series.poster_path}` : '',
        alt: `${series.name} backdrop`,
      },
    ],
  };

  return {
    title: pageTitle,
    description: pageDescription,
    openGraph,
  };
}

export default async function WatchSeriesPage({ params }: { params: { id: string } }) {
  const tmdb_id = Number(params.id);

  // Check if series is unavailable
  if (UNAVAILABLE_SERIES.includes(tmdb_id)) {
    return (
      <div className="container flex min-h-[60vh] items-center justify-center py-16">
        <Notice
          title="This title isn’t available"
          body="It was removed from the catalogue. Try browsing for something else."
          action={
            <Link href="/" className="btn-primary">
              Browse popular
            </Link>
          }
        />
      </div>
    );
  }

  // Fetched independently: a failure in one must not take down the page.
  const [series, similarSeries] = await Promise.all([
    getSeriesDetails(tmdb_id).catch((error) => {
      console.error(`Error fetching series details for ID ${tmdb_id}:`, error);
      return null;
    }),
    getSimilarSeries(tmdb_id).catch((error) => {
      console.error(`Error fetching similar series for ID ${tmdb_id}:`, error);
      return null;
    }),
  ]);

  if (!series) {
    return (
      <div className="container flex min-h-[60vh] items-center justify-center py-16">
        <Notice
          title="We couldn’t load this show"
          body="The details didn’t come through. Check your connection, then try again."
          action={
            <Link href={`/watch/series/${tmdb_id}`} className="btn-primary">
              Try again
            </Link>
          }
        />
      </div>
    );
  }

  // Render the client component with fetched data
  return <SeriesDetailClient series={series} similarSeries={similarSeries ?? undefined} />;
}
