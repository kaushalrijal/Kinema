export interface StreamingProvider {
  name: string;
  streamEndpoint: string;
}

export function getMovieStreamingProviders(tmdbId: number): StreamingProvider[] {
  return [
    {
      name: "Kinema Player",
      streamEndpoint: `/api/stream/movie/${tmdbId}`,
    },
  ];
}

export function getSeriesStreamingProviders(
  tmdbId: number,
  season: number,
  episode: number
): StreamingProvider[] {
  return [
    {
      name: "Kinema Player",
      streamEndpoint: `/api/stream/tv/${tmdbId}?season=${season}&episode=${episode}`,
    },
  ];
}
