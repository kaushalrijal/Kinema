import React from "react";
import Image from "next/image";
import Link from "next/link";
import { getMovieDetails, getSimilarMovies } from "@/utils/request";
import Card from "@/components/ui/cards/card";
import Notice from "@/components/ui/feedback/Notice";
import MoviePlayerClient from "./MoviePlayerClient";

import { Metadata } from "next";
import Script from "next/script";

// List of unavailable movies (consider moving this to a config or env var)
const UNAVAILABLE_MOVIES = [1144681, 1064486];

export async function generateMetadata({
  params,
}: {
  params: { id: number };
}): Promise<Metadata> {
  if (UNAVAILABLE_MOVIES.includes(Number(params.id))) {
    return {
      title: "Content Not Available - Kinema",
      description: "This content is currently not available on Kinema",
    };
  }

  const movie = await getMovieDetails(params.id);

  if (!movie) {
    return {
      title: "Movie Not Found - Kinema",
      description: "Details for this movie could not be loaded.",
    };
  }

  const { title, release_date, backdrop_path } = movie;
  const year = release_date ? release_date.split("-")[0] : "";
  const pageTitle = `Watch ${title} (${year}) - Kinema`;
  const pageDescription = `${title} movie stream, ${title} online movie download, watch ${title} online, ${title} watch online, ${title} free download, ${title} online streaming, kinema, kinematv, kinema tv, kinema hd, kinematv hd, watch ${title} movie online`;

  const openGraph = {
    type: "website",
    url: `https://kinematv.vercel.app/watch/movie/${params.id}`,
    images: [
      {
        url: `https://image.tmdb.org/t/p/original/${backdrop_path}`,
        alt: `${title} backdrop`,
      },
    ],
  };

  return {
    title: pageTitle,
    description: pageDescription,
    openGraph,
  };
}

export default async function WatchMoviePage({
  params,
}: {
  params: { id: string };
}) {
  const tmdb_id = Number(params.id);

  if (UNAVAILABLE_MOVIES.includes(tmdb_id)) {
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
  const [movie, similarMovies] = await Promise.all([
    getMovieDetails(tmdb_id).catch((error) => {
      console.error(`Error fetching movie details for ID ${tmdb_id}:`, error);
      return null;
    }),
    getSimilarMovies(tmdb_id).catch((error) => {
      console.error(`Error fetching similar movies for ID ${tmdb_id}:`, error);
      return null;
    }),
  ]);

  if (!movie) {
    return (
      <div className="container flex min-h-[60vh] items-center justify-center py-16">
        <Notice
          title="We couldn’t load this movie"
          body="The details didn’t come through. Check your connection, then try again."
          action={
            <Link
              href={`/watch/movie/${tmdb_id}`}
              className="btn-primary"
            >
              Try again
            </Link>
          }
        />
      </div>
    );
  }

  const productionCompanies =
    movie.production_companies?.map((producer) => producer.name).join(", ") ||
    "";
  const genres = movie.genres?.map((genre) => genre.name).join(", ") || "";
  const rating =
    movie.vote_average > 0 ? movie.vote_average.toFixed(1) : null;

  const movieStructuredData = {
    "@context": "https://schema.org",
    "@type": "Movie",
    name: movie.title,
    image: `https://image.tmdb.org/t/p/original/${movie.poster_path}`,
    description: movie.overview,
    datePublished: movie.release_date,
    duration: `PT${movie.runtime}M`,
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: movie.vote_average,
      bestRating: "10",
      worstRating: "0",
      ratingCount: movie.vote_count,
    },
    genre: movie.genres?.map((genre) => genre.name),
    actor: movie.credits?.cast?.slice(0, 5).map((actor) => ({
      "@type": "Person",
      name: actor.name,
    })),
    director: movie.credits?.crew
      ?.filter((person) => person.job === "Director")
      .map((director) => ({
        "@type": "Person",
        name: director.name,
      })),
  };

  return (
    <>
      <Script
        id="movie-schema"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(movieStructuredData),
        }}
      />
      <div className="container min-h-screen space-y-12 py-8">
        {movie.id && (
          <MoviePlayerClient
            tmdbId={movie.id}
            backdropPath={movie.backdrop_path}
            title={movie.title}
          />
        )}

        <div className="flex flex-col gap-8 md:flex-row">
          {/* Poster */}
          {movie.poster_path && (
            <div className="relative mx-auto aspect-[2/3] w-full max-w-[180px] shrink-0 md:mx-0 md:max-w-[250px]">
              <Image
                src={`https://image.tmdb.org/t/p/w500${movie.poster_path}`}
                alt={`${movie.title} poster`}
                fill
                className="rounded-[2px] border-2 border-ink object-cover"
                priority
                unoptimized
              />
            </div>
          )}

          {/* Info */}
          <div className="min-w-0 space-y-6">
            <h1 className="page-title">{movie.title}</h1>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              {movie.release_date && (
                <span className="badge">
                  {new Date(movie.release_date).getFullYear()}
                </span>
              )}
              {movie.runtime && <span className="badge">{movie.runtime} min</span>}
              {rating && (
                <span className="badge">★ {rating} TMDB</span>
              )}
            </div>

            {movie.overview && (
              <p className="max-w-[65ch] text-base leading-relaxed text-ink-2 sm:text-lg">
                {movie.overview}
              </p>
            )}

            <div className="grid max-w-3xl grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              {genres && (
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">Genres</span>
                  <p className="text-ink">{genres}</p>
                </div>
              )}
              {productionCompanies && (
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">Production</span>
                  <p className="text-ink">
                    {productionCompanies}
                  </p>
                </div>
              )}
              {movie.spoken_languages?.[0]?.english_name && (
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">Language</span>
                  <p className="text-ink">
                    {movie.spoken_languages[0].english_name}
                  </p>
                </div>
              )}
              {movie.production_countries?.[0]?.name && (
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">Country</span>
                  <p className="text-ink">
                    {movie.production_countries[0].name}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {similarMovies?.results && similarMovies.results.length > 0 && (
          <section className="space-y-6">
            <h2 className="section-title">You may also like</h2>
            <div className="poster-grid">
              {similarMovies.results.map((similarItem) => {
                const mediaType =
                  "media_type" in similarItem && similarItem.media_type === "tv"
                    ? "series"
                    : "movie";
                const title =
                  "title" in similarItem ? similarItem.title : similarItem.name;
                const date =
                  "release_date" in similarItem
                    ? similarItem.release_date
                    : similarItem.first_air_date;

                return (
                  <Card
                    key={similarItem.id}
                    href={`/watch/${mediaType}/${similarItem.id}`}
                    Img={similarItem.poster_path}
                    Title={title}
                    Year={date ? new Date(date).getFullYear() : undefined}
                    Rating={
                      similarItem.vote_average > 0
                        ? similarItem.vote_average.toFixed(1)
                        : undefined
                    }
                  />
                );
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
