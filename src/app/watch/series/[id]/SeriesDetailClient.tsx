"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import KinemaVideoPlayer from "@/components/player/KinemaVideoPlayer";
import Card from "@/components/ui/cards/card";
import { prefetchStream } from "@/lib/streamClient";
import { ShowDetails, SimilarResponse } from "@/types";

interface SeriesDetailClientProps {
  series: ShowDetails;
  similarSeries?: SimilarResponse;
}

export default function SeriesDetailClient({
  series,
  similarSeries,
}: SeriesDetailClientProps) {
  const displaySeasons = useMemo(
    () => series.seasons?.filter((s) => s.season_number > 0) ?? [],
    [series.seasons]
  );

  const [selectedSeason, setSelectedSeason] = useState(
    displaySeasons[0]?.season_number ?? 1
  );
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const isMounted = useRef(false);

  const endpoint = `/api/stream/tv/${series.id}?season=${selectedSeason}&episode=${selectedEpisode}`;
  const posterUrl = series.backdrop_path
    ? `https://image.tmdb.org/t/p/original${series.backdrop_path}`
    : series.poster_path
      ? `https://image.tmdb.org/t/p/original${series.poster_path}`
      : undefined;

  // Resolve the selected episode while the visitor browses, so Play is instant.
  useEffect(() => {
    prefetchStream(endpoint);
  }, [endpoint]);

  // Keep the tab title in step with the selected episode.
  useEffect(() => {
    if (!isMounted.current) {
      isMounted.current = true;
      return;
    }
    document.title = `Watch ${series.name} - S${selectedSeason}E${selectedEpisode} - Kinema`;
  }, [series, selectedSeason, selectedEpisode]);

  const episodeCount =
    displaySeasons.find((s) => s.season_number === selectedSeason)
      ?.episode_count ?? 0;

  const genres = series.genres?.map((genre) => genre.name).join(", ") || "";
  const productionCompanies =
    series.production_companies?.map((producer) => producer.name).join(", ") ||
    "";
  const rating = series.vote_average > 0 ? series.vote_average.toFixed(1) : null;

  return (
    <div className="container min-h-screen space-y-12 py-8">
      <KinemaVideoPlayer
        posterUrl={posterUrl}
        sourceEndpoint={endpoint}
        title={`${series.name} — S${selectedSeason}E${selectedEpisode}`}
      />

      {/* Playback controls */}
      <div className="space-y-6">
        {displaySeasons.length > 0 && (
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <label
                htmlFor="season-select"
                className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2"
              >
                Season
              </label>
              <select
                id="season-select"
                value={selectedSeason}
                onChange={(e) => {
                  setSelectedSeason(Number(e.target.value));
                  setSelectedEpisode(1);
                }}
                className="field w-40"
              >
                {displaySeasons.map((season) => (
                  <option key={season.id} value={season.season_number}>
                    Season {season.season_number}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="episode-select"
                className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2"
              >
                Episode
              </label>
              <select
                id="episode-select"
                value={selectedEpisode}
                onChange={(e) => {
                  setSelectedEpisode(Number(e.target.value));
                }}
                className="field w-40"
              >
                {Array.from({ length: episodeCount }, (_, i) => i + 1).map(
                  (episodeNum) => (
                    <option key={episodeNum} value={episodeNum}>
                      Episode {episodeNum}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex flex-col gap-8 md:flex-row">
        {series.poster_path && (
          <div className="relative mx-auto aspect-[2/3] w-full max-w-[180px] shrink-0 md:mx-0 md:max-w-[250px]">
            <Image
              src={`https://image.tmdb.org/t/p/w500${series.poster_path}`}
              alt={`${series.name} poster`}
              fill
              className="rounded-[2px] border-2 border-ink object-cover"
              priority
              unoptimized
            />
          </div>
        )}

        <div className="min-w-0 space-y-6">
          <h1 className="page-title">{series.name}</h1>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            {series.first_air_date && (
              <span className="badge">
                {new Date(series.first_air_date).getFullYear()}
              </span>
            )}
            {series.number_of_seasons && (
              <span className="badge">
                {series.number_of_seasons}{" "}
                {series.number_of_seasons === 1 ? "season" : "seasons"}
              </span>
            )}
            {series.number_of_episodes && (
              <span className="badge">
                {series.number_of_episodes}{" "}
                {series.number_of_episodes === 1 ? "episode" : "episodes"}
              </span>
            )}
            {rating && <span className="badge">★ {rating} TMDB</span>}
          </div>

          {series.overview && (
            <p className="max-w-[65ch] text-base leading-relaxed text-ink-2 sm:text-lg">
              {series.overview}
            </p>
          )}

          <div className="grid max-w-3xl grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {genres && (
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                  Genres
                </span>
                <p className="text-ink">{genres}</p>
              </div>
            )}
            {productionCompanies && (
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                  Production
                </span>
                <p className="text-ink">{productionCompanies}</p>
              </div>
            )}
            {series.spoken_languages?.[0]?.english_name && (
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                  Language
                </span>
                <p className="text-ink">
                  {series.spoken_languages[0].english_name}
                </p>
              </div>
            )}
            {series.origin_country?.[0] && (
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-2">
                  Country
                </span>
                <p className="text-ink">{series.origin_country[0]}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Similar */}
      {similarSeries?.results && similarSeries.results.length > 0 && (
        <section className="space-y-6">
          <h2 className="section-title">You may also like</h2>
          <div className="poster-grid">
            {similarSeries.results.map((similarItem) => {
              const isMovie = "title" in similarItem;
              const title = isMovie ? similarItem.title : similarItem.name;
              const date = isMovie
                ? similarItem.release_date
                : similarItem.first_air_date;

              return (
                <Card
                  key={similarItem.id}
                  href={`/watch/${isMovie ? "movie" : "series"}/${similarItem.id}`}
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
  );
}
