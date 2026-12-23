"use client";

import React, { useEffect } from "react";
import KinemaVideoPlayer from "@/components/player/KinemaVideoPlayer";
import { prefetchStream } from "@/lib/streamClient";

interface MoviePlayerClientProps {
  tmdbId: number;
  backdropPath?: string;
  title?: string;
}

export default function MoviePlayerClient({
  tmdbId,
  backdropPath,
  title = "this movie",
}: MoviePlayerClientProps) {
  const endpoint = `/api/stream/movie/${tmdbId}`;
  const posterUrl = backdropPath
    ? `https://image.tmdb.org/t/p/original${backdropPath}`
    : undefined;

  // Resolve the best source while the visitor reads the page, so pressing
  // Play starts playback instead of waiting on provider round-trips.
  useEffect(() => {
    prefetchStream(endpoint);
  }, [endpoint]);

  return (
    <KinemaVideoPlayer
      posterUrl={posterUrl}
      sourceEndpoint={endpoint}
      title={title}
    />
  );
}
