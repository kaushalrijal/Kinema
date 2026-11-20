export const STREAM_PROVIDER_ORDER = [
  "vidsrc",
  "vidrock",
  "vidlink",
  "vidzee",
  "icefy",
  "vidnest",
  "vixsrc",
  "popr",
] as const;

const EZVID_API_ORIGIN = "https://api.ezvidapi.com";
const STREAM_RESOLVE_TIMEOUT_MS = 9000;

export interface ResolvedStream {
  provider: string;
  streamUrl: string;
  streamType: string;
  subtitles: unknown[];
}

interface EzVidApiResponse {
  provider?: string;
  stream_url?: string;
  stream_type?: string;
  subtitles?: unknown[];
}

function timeoutSignal(timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeout),
  };
}

async function fetchJsonWithTimeout(url: string) {
  const timeout = timeoutSignal(STREAM_RESOLVE_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
      signal: timeout.signal,
    });

    if (!response.ok) {
      throw new Error(`Stream provider returned ${response.status}`);
    }

    return (await response.json()) as EzVidApiResponse;
  } finally {
    timeout.clear();
  }
}

async function verifyHlsPlaylist(streamUrl: string) {
  const timeout = timeoutSignal(STREAM_RESOLVE_TIMEOUT_MS);

  try {
    const response = await fetch(streamUrl, {
      cache: "no-store",
      headers: {
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
      },
      signal: timeout.signal,
    });

    if (!response.ok) {
      throw new Error(`Playlist returned ${response.status}`);
    }

    const playlist = await response.text();
    if (!playlist.includes("#EXTM3U")) {
      throw new Error("Playlist is not valid HLS");
    }

    const playlistUrl = response.url || streamUrl;
    const mediaPlaylist = playlist.includes("#EXT-X-STREAM-INF")
      ? await fetchNestedPlaylist(playlist, playlistUrl, timeout.signal)
      : { playlist, playlistUrl };

    const firstSegment = firstPlaylistUrl(mediaPlaylist.playlist);
    if (!firstSegment) {
      throw new Error("Playlist does not include media segments");
    }

    const segmentUrl = new URL(firstSegment, mediaPlaylist.playlistUrl);
    const segmentResponse = await fetch(segmentUrl, {
      cache: "no-store",
      headers: {
        Range: "bytes=0-2047",
      },
      signal: timeout.signal,
    });

    if (!segmentResponse.ok) {
      throw new Error(`First media segment returned ${segmentResponse.status}`);
    }
  } finally {
    timeout.clear();
  }
}

function firstPlaylistUrl(playlist: string) {
  return playlist
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("#"));
}

async function fetchNestedPlaylist(
  playlist: string,
  playlistUrl: string,
  signal: AbortSignal
) {
  const nestedUrl = firstPlaylistUrl(playlist);
  if (!nestedUrl) {
    throw new Error("Master playlist does not include variants");
  }

  const response = await fetch(new URL(nestedUrl, playlistUrl), {
    cache: "no-store",
    headers: {
      Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Nested playlist returned ${response.status}`);
  }

  const nestedPlaylist = await response.text();
  if (!nestedPlaylist.includes("#EXTM3U")) {
    throw new Error("Nested playlist is not valid HLS");
  }

  return {
    playlist: nestedPlaylist,
    playlistUrl: response.url,
  };
}

async function resolveFromProvider(resolveUrl: string, provider: string) {
  const data = await fetchJsonWithTimeout(resolveUrl);

  if (!data.stream_url || data.stream_type !== "hls") {
    throw new Error(`Provider ${provider} did not return an HLS stream`);
  }

  await verifyHlsPlaylist(data.stream_url);

  return {
    provider: data.provider || provider,
    streamUrl: data.stream_url,
    streamType: data.stream_type,
    subtitles: data.subtitles || [],
  };
}

export async function resolveMovieStream(
  tmdbId: string
): Promise<ResolvedStream> {
  const failures: string[] = [];

  for (const provider of STREAM_PROVIDER_ORDER) {
    const url = `${EZVID_API_ORIGIN}/movie/${provider}/${tmdbId}`;

    try {
      return await resolveFromProvider(url, provider);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${provider}: ${message}`);
    }
  }

  throw new Error(`No playable movie stream found. ${failures.join(" | ")}`);
}

export async function resolveTvStream(
  tmdbId: string,
  season: string,
  episode: string
): Promise<ResolvedStream> {
  const failures: string[] = [];

  for (const provider of STREAM_PROVIDER_ORDER) {
    const params = new URLSearchParams({ season, episode });
    const url = `${EZVID_API_ORIGIN}/tv/${provider}/${tmdbId}?${params}`;

    try {
      return await resolveFromProvider(url, provider);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${provider}: ${message}`);
    }
  }

  throw new Error(`No playable episode stream found. ${failures.join(" | ")}`);
}
