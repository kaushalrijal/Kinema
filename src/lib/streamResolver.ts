import crypto from "crypto";
import {
  BROWSER_USER_AGENT,
  PROXY_HEADERS,
  materializeOrigin,
  rewritePlaylistThroughProxy,
  signProxyUrl,
} from "./streamProxy";

export const STREAM_PROVIDER_ORDER = [
  "vixsrc",
  "lookmovie",
  "castle",
  "watchout",
  "meowtv",
] as const;

const VIXSRC_ORIGIN = "https://vixsrc.to";
const STREAM_RESOLVE_TIMEOUT_MS = 8000;
const STREAM_CACHE_TTL_MS = 10 * 60 * 1000;
const TMDB_META_TTL_MS = 24 * 60 * 60 * 1000;

export interface AudioTrack {
  label: string;
  language: string;
  isDefault: boolean;
}

export interface SubtitleTrack {
  label: string;
  language: string;
  isDefault: boolean;
  /** Present for external WebVTT subtitle files (played via a <track>). */
  url?: string;
}

export interface ResolvedStream {
  provider: string;
  providerId: string;
  streamUrl: string;
  streamType: string;
  masterPlaylist?: string;
  subtitles: SubtitleTrack[];
  audioTracks: AudioTrack[];
  expiresAt: number;
}

interface ProviderResult {
  provider: string;
  streamUrl: string;
  streamType: string;
  masterPlaylist?: string;
  subtitles: SubtitleTrack[];
  audioTracks: AudioTrack[];
  expiresAt?: number;
}

interface CacheEntry {
  value: ResolvedStream;
  expiresAt: number;
}

interface InFlightEntry {
  promise: Promise<ResolvedStream>;
}

interface TmdbMeta {
  title: string;
  originalTitle: string;
  titles: string[];
  year?: number;
  imdbId?: string;
}

type ResolverGlobal = typeof globalThis & {
  __kinemaStreamCache?: Map<string, CacheEntry>;
  __kinemaStreamInFlight?: Map<string, InFlightEntry>;
  __kinemaTmdbMetaCache?: Map<string, { value: TmdbMeta; expiresAt: number }>;
};

const resolverGlobal = globalThis as ResolverGlobal;
const streamCache =
  resolverGlobal.__kinemaStreamCache ??
  (resolverGlobal.__kinemaStreamCache = new Map<string, CacheEntry>());
const inFlight =
  resolverGlobal.__kinemaStreamInFlight ??
  (resolverGlobal.__kinemaStreamInFlight = new Map<string, InFlightEntry>());
const tmdbMetaCache =
  resolverGlobal.__kinemaTmdbMetaCache ??
  (resolverGlobal.__kinemaTmdbMetaCache = new Map<
    string,
    { value: TmdbMeta; expiresAt: number }
  >());

function timeoutSignal(timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeout),
  };
}

async function fetchText(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = STREAM_RESOLVE_TIMEOUT_MS,
  init?: RequestInit
) {
  const timeout = timeoutSignal(timeoutMs);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "*/*",
        ...headers,
      },
      signal: timeout.signal,
    });

    if (!response.ok) {
      throw new Error(`Request returned ${response.status}`);
    }

    return await response.text();
  } finally {
    timeout.clear();
  }
}

async function fetchJson<T = any>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = STREAM_RESOLVE_TIMEOUT_MS,
  init?: RequestInit
): Promise<T> {
  const text = await fetchText(
    url,
    { Accept: "application/json", ...headers },
    timeoutMs,
    init
  );
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Provider returned an invalid response");
  }
}

function parseAttribute(line: string, name: string) {
  const match = line.match(new RegExp(`${name}=(?:"([^"]*)"|([^,]*))`));
  return match?.[1] ?? match?.[2] ?? "";
}

function parseAudioTracks(playlist: string): AudioTrack[] {
  return playlist
    .split("\n")
    .filter((line) => line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO"))
    .map((line) => ({
      label: parseAttribute(line, "NAME"),
      language: parseAttribute(line, "LANGUAGE"),
      isDefault: parseAttribute(line, "DEFAULT") === "YES",
    }));
}

function parseSubtitleTracks(playlist: string): SubtitleTrack[] {
  return playlist
    .split("\n")
    .filter((line) => line.startsWith("#EXT-X-MEDIA:TYPE=SUBTITLES"))
    .map((line) => ({
      label: parseAttribute(line, "NAME"),
      language: parseAttribute(line, "LANGUAGE"),
      isDefault: parseAttribute(line, "DEFAULT") === "YES",
    }));
}

function rewriteMasterPlaylist(playlist: string, playlistUrl: string) {
  const lines = playlist.split("\n");
  const audioLines = lines.filter((line) =>
    line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO")
  );
  const englishAudio = audioLines.find((line) =>
    /^(en|eng)$/i.test(parseAttribute(line, "LANGUAGE"))
  );
  const preferredAudioLine = englishAudio ?? audioLines[0];

  return lines
    .map((originalLine) => {
      let line = originalLine;

      if (line.startsWith("#EXT-X-MEDIA:")) {
        line = line.replace(
          /URI="([^"]+)"/,
          (_match, uri: string) => `URI="${new URL(uri, playlistUrl).toString()}"`
        );

        if (line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO")) {
          const isPreferred = originalLine === preferredAudioLine;
          line = line
            .replace(/DEFAULT=(YES|NO)/, `DEFAULT=${isPreferred ? "YES" : "NO"}`)
            .replace(
              /AUTOSELECT=(YES|NO)/,
              `AUTOSELECT=${isPreferred ? "YES" : "NO"}`
            );
        } else if (line.startsWith("#EXT-X-MEDIA:TYPE=SUBTITLES")) {
          line = line
            .replace(/DEFAULT=YES/, "DEFAULT=NO")
            .replace(/AUTOSELECT=YES/, "AUTOSELECT=NO");
        }
      } else if (line && !line.startsWith("#")) {
        line = new URL(line, playlistUrl).toString();
      }

      return line;
    })
    .join("\n");
}

/* -------------------------------------------------------------------------- */
/* TMDB metadata (title lookup for providers that search by name)              */
/* -------------------------------------------------------------------------- */

async function getTmdbMeta(
  mediaType: "movie" | "tv",
  tmdbId: string
): Promise<TmdbMeta | null> {
  const key = `${mediaType}:${tmdbId}`;
  const now = Date.now();
  const cached = tmdbMetaCache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;

  const apiKey =
    process.env.NEXT_PUBLIC_API_KEY || process.env.TMDB_API_KEY || "";
  if (!apiKey) return null;

  try {
    const data = await fetchJson<any>(
      `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(
        tmdbId
      )}?api_key=${apiKey}&append_to_response=external_ids,alternative_titles`,
      {},
      7000
    );

    const title = String(
      mediaType === "tv" ? data.name || data.title || "" : data.title || data.name || ""
    );
    const originalTitle = String(
      mediaType === "tv"
        ? data.original_name || ""
        : data.original_title || ""
    );
    const releaseDate = String(
      mediaType === "tv" ? data.first_air_date || "" : data.release_date || ""
    );
    const year = /^\d{4}/.test(releaseDate)
      ? Number(releaseDate.slice(0, 4))
      : undefined;

    const altRaw =
      data.alternative_titles?.titles ??
      data.alternative_titles?.results ??
      [];
    const altTitles = Array.isArray(altRaw)
      ? altRaw
          .map((item: any) =>
            typeof item?.title === "string" ? item.title : item?.name
          )
          .filter((value: unknown): value is string => typeof value === "string")
      : [];

    const titles = Array.from(
      new Set([title, originalTitle, ...altTitles].filter(Boolean))
    ).slice(0, 6);

    if (!title) return null;

    const meta: TmdbMeta = {
      title,
      originalTitle,
      titles,
      year,
      imdbId: data.imdb_id || data.external_ids?.imdb_id || undefined,
    };
    tmdbMetaCache.set(key, { value: meta, expiresAt: now + TMDB_META_TTL_MS });
    return meta;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Provider 1 — VixSrc                                                         */
/* -------------------------------------------------------------------------- */

interface VixSrcStream {
  name?: string;
  active?: boolean;
  url?: string;
}

function parseVixSrcEmbed(html: string) {
  const streamsMatch = html.match(/window\.streams\s*=\s*(\[[\s\S]*?\]);/);
  if (!streamsMatch) {
    throw new Error("Could not find stream servers in embed page");
  }

  const streams = JSON.parse(streamsMatch[1]) as VixSrcStream[];
  if (!Array.isArray(streams) || streams.length === 0) {
    throw new Error("Embed page did not list any stream servers");
  }

  const token = html.match(/['"]token['"]\s*:\s*['"]([^'"]*)['"]/)?.[1];
  const expires = html.match(/['"]expires['"]\s*:\s*['"]([^'"]*)['"]/)?.[1];
  const asn = html.match(/['"]asn['"]\s*:\s*['"]([^'"]*)['"]/)?.[1];

  if (!token || !expires) {
    throw new Error("Could not extract playback token from embed page");
  }

  return { streams, token, expires, asn };
}

function buildPlaylistUrl(
  streamUrl: string,
  token: string,
  expires: string,
  asn?: string
) {
  const url = new URL(streamUrl);
  url.searchParams.set("token", token);
  url.searchParams.set("expires", expires);
  if (asn) {
    url.searchParams.set("asn", asn);
  }
  return url.toString();
}

async function resolveVixSrc(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<ProviderResult> {
  const apiUrl =
    mediaType === "tv"
      ? `${VIXSRC_ORIGIN}/api/tv/${encodeURIComponent(tmdbId)}/${encodeURIComponent(season || "1")}/${encodeURIComponent(episode || "1")}`
      : `${VIXSRC_ORIGIN}/api/movie/${encodeURIComponent(tmdbId)}`;

  const apiText = await fetchText(apiUrl, {
    Accept: "application/json",
    Referer: `${VIXSRC_ORIGIN}/`,
  });

  let apiData: { src?: string };
  try {
    apiData = JSON.parse(apiText) as { src?: string };
  } catch {
    throw new Error("Stream provider did not return a valid response");
  }

  if (!apiData.src) {
    throw new Error("This title is not available on VixSrc");
  }

  const embedUrl = new URL(apiData.src, VIXSRC_ORIGIN).toString();
  const embedHtml = await fetchText(embedUrl, {
    Accept: "text/html,application/xhtml+xml,*/*",
    Referer: `${VIXSRC_ORIGIN}/`,
  });

  const { streams, token, expires, asn } = parseVixSrcEmbed(embedHtml);
  const expiresAt = Number(expires) * 1000;
  const failures: string[] = [];

  const orderedStreams = [...streams].sort(
    (a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active))
  );

  for (const stream of orderedStreams) {
    if (!stream.url) continue;

    const playlistUrl = buildPlaylistUrl(stream.url, token, expires, asn);

    try {
      const playlist = await fetchText(playlistUrl, {
        Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*",
        Referer: `${VIXSRC_ORIGIN}/`,
      });

      if (
        !playlist.includes("#EXTM3U") ||
        !playlist.includes("#EXT-X-STREAM-INF")
      ) {
        throw new Error("Playlist does not contain any playable variants");
      }

      return {
        provider: "VixSrc",
        streamUrl: playlistUrl,
        streamType: "hls",
        masterPlaylist: rewriteMasterPlaylist(playlist, playlistUrl),
        subtitles: parseSubtitleTracks(playlist),
        audioTracks: parseAudioTracks(playlist),
        expiresAt,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${stream.name || "server"}: ${message}`);
    }
  }

  throw new Error(
    `No playable stream found${failures.length ? `. ${failures.join(" | ")}` : ""}`
  );
}

/* -------------------------------------------------------------------------- */
/* Provider 2 — LookMovie (via the lmscript catalogue)                         */
/* -------------------------------------------------------------------------- */

const LOOKMOVIE_QUALITY_ORDER = ["1080p", "720p", "480p", "360p"];
const LOOKMOVIE_BANDWIDTH: Record<string, number> = {
  "1080p": 5_000_000,
  "720p": 2_800_000,
  "480p": 1_400_000,
  "360p": 800_000,
};
const LOOKMOVIE_RESOLUTION: Record<string, string> = {
  "1080p": "1920x1080",
  "720p": "1280x720",
  "480p": "854x480",
  "360p": "640x360",
};

function qualityRank(quality: string) {
  const index = LOOKMOVIE_QUALITY_ORDER.indexOf(quality.toLowerCase());
  return index === -1 ? LOOKMOVIE_QUALITY_ORDER.length : index;
}

async function resolveLookMovie(
  mediaType: "movie" | "tv",
  tmdbId: string
): Promise<ProviderResult> {
  if (mediaType !== "movie") {
    throw new Error("LookMovie is films only");
  }

  const meta = await getTmdbMeta("movie", tmdbId);
  if (!meta) {
    throw new Error("Could not load title metadata");
  }

  let matched: any = null;
  for (const title of meta.titles.slice(0, 4)) {
    let data: any;
    try {
      data = await fetchJson<any>(
        `https://lmscript.xyz/v1/movies?filters[q]=${encodeURIComponent(
          title
        )}&expand=streams`,
        {},
        7000
      );
    } catch {
      continue;
    }

    const items = data?.items;
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const matchesId =
        String(item.tmdb_prefix) === tmdbId ||
        String(item.tmdb_id) === tmdbId;
      const matchesTitle =
        typeof item.title === "string" &&
        item.title.toLowerCase() === title.toLowerCase();
      if (matchesId || matchesTitle) {
        matched = item;
        break;
      }
    }
    if (matched) break;
  }

  if (!matched) {
    throw new Error("LookMovie has no match for this title");
  }

  const rawStreams =
    matched.streams && typeof matched.streams === "object"
      ? matched.streams
      : {};
  const qualities = Object.keys(rawStreams)
    .filter(
      (quality) =>
        typeof rawStreams[quality] === "string" &&
        rawStreams[quality].startsWith("http")
    )
    .sort((a, b) => qualityRank(a) - qualityRank(b));

  if (qualities.length === 0) {
    throw new Error("LookMovie returned no playable streams");
  }

  const variants = qualities.map((quality) => ({
    quality,
    url: rawStreams[quality] as string,
  }));

  if (variants.length === 1) {
    return {
      provider: "LookMovie",
      streamUrl: variants[0].url,
      streamType: "hls",
      subtitles: [],
      audioTracks: [],
    };
  }

  // Present the per-quality media playlists as one synthetic master so the
  // player gets a real quality selector and ABR can pick between them.
  const master = [
    "#EXTM3U",
    "#EXT-X-VERSION:3",
    ...variants.flatMap((variant) => [
      `#EXT-X-STREAM-INF:BANDWIDTH=${
        LOOKMOVIE_BANDWIDTH[variant.quality.toLowerCase()] || 1_500_000
      },RESOLUTION=${
        LOOKMOVIE_RESOLUTION[variant.quality.toLowerCase()] || "854x480"
      }`,
      variant.url,
    ]),
  ].join("\n");

  return {
    provider: "LookMovie",
    streamUrl: variants[0].url,
    streamType: "hls",
    masterPlaylist: master,
    subtitles: [],
    audioTracks: [],
  };
}

/* -------------------------------------------------------------------------- */
/* Provider 3 — Castle (movies + TV)                                           */
/* -------------------------------------------------------------------------- */

const CASTLE_BASE = "https://api.hlowb.com";
const CASTLE_PACKAGE = "com.external.castle";
const CASTLE_CHANNEL = "IndiaA";
const CASTLE_CLIENT = "1";
const CASTLE_LANG = "en-US";
const CASTLE_SUFFIX = "T!BgJB";
const CASTLE_API_HEADERS: Record<string, string> = {
  "User-Agent": "okhttp/4.9.3",
  Accept: "application/json",
  "Accept-Language": "en-US,en;q=0.9",
  Connection: "Keep-Alive",
  Referer: CASTLE_BASE,
};

function castleDecrypt(encryptedB64: string, securityKeyB64: string) {
  const securityBytes = Buffer.from(securityKeyB64, "base64");
  const combined = Buffer.concat([
    securityBytes,
    Buffer.from(CASTLE_SUFFIX, "utf-8"),
  ]).subarray(0, 16);
  const key = combined;
  const iv = combined;
  const ciphertext = Buffer.from(encryptedB64, "base64");

  try {
    const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf-8");
  } catch {
    const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
    decipher.setAutoPadding(false);
    const raw = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    // Strip PKCS#7 padding manually if the strict decrypt above failed.
    const pad = raw[raw.length - 1];
    const end = pad > 0 && pad <= 16 ? raw.length - pad : raw.length;
    return raw.subarray(0, end).toString("utf-8");
  }
}

function castleExtractCipher(responseText: string) {
  try {
    const parsed = JSON.parse(responseText);
    if (parsed && typeof parsed === "object" && parsed.data) {
      return typeof parsed.data === "string"
        ? parsed.data.trim()
        : JSON.stringify(parsed.data);
    }
  } catch {
    // Raw cipher text response.
  }
  return responseText.trim();
}

function castleDataBlock(obj: any) {
  if (obj && typeof obj === "object" && "data" in obj) return obj.data;
  return obj;
}

async function castleDecryptedRequest(
  url: string,
  securityKey: string,
  init?: { method?: string; body?: unknown }
) {
  const text = await fetchText(
    url,
    {
      ...CASTLE_API_HEADERS,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    8000,
    init?.body
      ? { method: init.method || "POST", body: JSON.stringify(init.body) }
      : undefined
  );
  const cipher = castleExtractCipher(text);
  const decrypted = castleDecrypt(cipher, securityKey);
  return JSON.parse(decrypted);
}

async function resolveCastle(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<ProviderResult> {
  const meta = await getTmdbMeta(mediaType, tmdbId);
  if (!meta) throw new Error("Could not load title metadata");

  const keyData = await fetchJson<any>(
    `${CASTLE_BASE}/v0.1/system/getSecurityKey/1?channel=${CASTLE_CHANNEL}&clientType=${CASTLE_CLIENT}&lang=${CASTLE_LANG}`,
    CASTLE_API_HEADERS,
    7000
  );
  const securityKey = keyData?.data;
  if (typeof securityKey !== "string" || !securityKey) {
    throw new Error("Castle security key unavailable");
  }

  const keyword = `${meta.title}${meta.year ? ` ${meta.year}` : ""}`;
  const searchParams = new URLSearchParams({
    channel: CASTLE_CHANNEL,
    clientType: CASTLE_CLIENT,
    keyword,
    lang: CASTLE_LANG,
    mode: "1",
    packageName: CASTLE_PACKAGE,
    page: "1",
    size: "30",
  });
  const search = await castleDecryptedRequest(
    `${CASTLE_BASE}/film-api/v1.1.0/movie/searchByKeyword?${searchParams.toString()}`,
    securityKey
  );
  const searchData = castleDataBlock(search);
  const rows: any[] = Array.isArray(searchData?.rows) ? searchData.rows : [];
  if (rows.length === 0) throw new Error("Castle found no matching title");

  const wanted = meta.title.toLowerCase();
  const match =
    rows.find((row) => {
      const candidate = String(row?.title || row?.name || "").toLowerCase();
      return candidate.includes(wanted) || wanted.includes(candidate);
    }) ?? rows[0];
  let currentMovieId = String(
    match?.id ?? match?.redirectId ?? match?.redirectIdStr ?? ""
  );
  if (!currentMovieId) throw new Error("Castle movie id missing");

  const detailsParams = new URLSearchParams({
    channel: CASTLE_CHANNEL,
    clientType: CASTLE_CLIENT,
    lang: CASTLE_LANG,
    movieId: currentMovieId,
    packageName: CASTLE_PACKAGE,
  });
  let details = castleDataBlock(
    await castleDecryptedRequest(
      `${CASTLE_BASE}/film-api/v1.9.9/movie?${detailsParams.toString()}`,
      securityKey
    )
  );

  if (mediaType === "tv" && season) {
    const seasons: any[] = Array.isArray(details?.seasons)
      ? details.seasons
      : [];
    const seasonEntry = seasons.find(
      (entry) => Number(entry?.number) === Number(season)
    );
    if (
      seasonEntry?.movieId &&
      String(seasonEntry.movieId) !== currentMovieId
    ) {
      currentMovieId = String(seasonEntry.movieId);
      const seasonParams = new URLSearchParams({
        channel: CASTLE_CHANNEL,
        clientType: CASTLE_CLIENT,
        lang: CASTLE_LANG,
        movieId: currentMovieId,
        packageName: CASTLE_PACKAGE,
      });
      details = castleDataBlock(
        await castleDecryptedRequest(
          `${CASTLE_BASE}/film-api/v1.9.9/movie?${seasonParams.toString()}`,
          securityKey
        )
      );
    }
  }

  const episodes: any[] = Array.isArray(details?.episodes)
    ? details.episodes
    : [];
  let episodeEntry: any = null;
  if (mediaType === "tv") {
    episodeEntry =
      episodes.find((entry) => Number(entry?.number) === Number(episode)) ??
      null;
  } else {
    episodeEntry = episodes[0] ?? null;
  }
  if (!episodeEntry?.id) throw new Error("Castle episode not found");

  const episodeId = String(episodeEntry.id);
  const tracks: any[] = Array.isArray(episodeEntry.tracks)
    ? episodeEntry.tracks
    : [];

  const subtitles: SubtitleTrack[] = [];
  const seenSubtitles = new Set<string>();
  for (const track of tracks) {
    const subs = Array.isArray(track?.subtitles) ? track.subtitles : [];
    for (const sub of subs) {
      const url = typeof sub?.url === "string" ? sub.url : "";
      if (!url.startsWith("http") || seenSubtitles.has(url)) continue;
      seenSubtitles.add(url);
      subtitles.push({
        label: String(sub.title || sub.abbreviate || "Subtitles"),
        language: String(sub.abbreviate || ""),
        isDefault: false,
        // Proxied so the <track> is same-origin and never blocked by CORS.
        url: signProxyUrl("subtitle", url),
      });
    }
  }

  const videoParams = new URLSearchParams({
    clientType: CASTLE_CLIENT,
    packageName: CASTLE_PACKAGE,
    channel: CASTLE_CHANNEL,
    lang: CASTLE_LANG,
  });

  const extractVideoUrl = (videoResponse: any): string | null => {
    const data = castleDataBlock(videoResponse);
    if (!data) return null;
    if (Array.isArray(data.videos)) {
      const withUrl = data.videos.filter(
        (video: any) => typeof video?.url === "string" && video.url
      );
      // Prefer the highest resolution entry that actually carries a URL.
      withUrl.sort((a: any, b: any) => {
        const ra = Number(String(a?.resolutionDescription || "").match(/\d+/)?.[0] || 0);
        const rb = Number(String(b?.resolutionDescription || "").match(/\d+/)?.[0] || 0);
        return rb - ra;
      });
      if (withUrl.length > 0) return withUrl[0].url;
    }
    if (typeof data.videoUrl === "string" && data.videoUrl) {
      return data.videoUrl;
    }
    return null;
  };

  let streamUrl: string | null = null;
  const triedLanguages = new Set<string>();
  for (const track of tracks) {
    if (!track?.existIndividualVideo || !track?.languageId) continue;
    const languageId = String(track.languageId);
    if (triedLanguages.has(languageId)) continue;
    triedLanguages.add(languageId);
    try {
      const videoData = await castleDecryptedRequest(
        `${CASTLE_BASE}/film-api/v2.0.1/movie/getVideo2?${videoParams.toString()}`,
        securityKey,
        {
          method: "POST",
          body: {
            mode: "1",
            appMarket: "GuanWang",
            clientType: CASTLE_CLIENT,
            woolUser: "false",
            apkSignKey: "ED0955EB04E67A1D9F3305B95454FED485261475",
            androidVersion: "13",
            movieId: currentMovieId,
            episodeId,
            languageId,
            isNewUser: "true",
            resolution: "2",
            packageName: CASTLE_PACKAGE,
          },
        }
      );
      const candidate = extractVideoUrl(videoData);
      if (candidate) {
        streamUrl = candidate;
        break;
      }
    } catch {
      // Try the next language track.
    }
  }

  if (!streamUrl) {
    const videoData = await castleDecryptedRequest(
      `${CASTLE_BASE}/film-api/v2.0.1/movie/getVideo2?${videoParams.toString()}`,
      securityKey,
      {
        method: "POST",
        body: {
          mode: "1",
          appMarket: "GuanWang",
          clientType: CASTLE_CLIENT,
          woolUser: "false",
          apkSignKey: "ED0955EB04E67A1D9F3305B95454FED485261475",
          androidVersion: "13",
          movieId: currentMovieId,
          episodeId,
          isNewUser: "true",
          resolution: "2",
          packageName: CASTLE_PACKAGE,
        },
      }
    );
    streamUrl = extractVideoUrl(videoData);
  }

  if (!streamUrl) throw new Error("Castle returned no playable stream");

  return {
    provider: "Castle",
    streamUrl,
    streamType: "hls",
    subtitles,
    audioTracks: [],
  };
}

/* -------------------------------------------------------------------------- */
/* Provider 4 — WatchOut (via signed proxy: CDN requires Origin/Referer)       */
/* -------------------------------------------------------------------------- */

async function resolveWatchOut(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<ProviderResult> {
  const feedBase =
    "https://raw.githubusercontent.com/Watchout2025/api/refs/heads/main/hls";
  let streamUrl: string | null = null;

  if (mediaType === "movie") {
    try {
      const text = (await fetchText(`${feedBase}/movie/${tmdbId}`, {}, 6000)).trim();
      if (text.startsWith("http")) streamUrl = text;
    } catch {
      // No feed entry.
    }
  } else {
    for (const name of [`S${season || 1}.json`, `s${season || 1}.json`]) {
      try {
        const data = await fetchJson<Record<string, unknown>>(
          `${feedBase}/tv/${tmdbId}/${name}`,
          {},
          6000
        );
        const value = data?.[String(episode || 1)];
        if (typeof value === "string" && value.startsWith("http")) {
          streamUrl = value;
          break;
        }
      } catch {
        // Try the next casing.
      }
    }
  }

  if (!streamUrl) throw new Error("WatchOut has no stream for this title");

  let host = "";
  try {
    host = new URL(streamUrl).hostname;
  } catch {
    throw new Error("WatchOut returned an invalid URL");
  }
  if (/(hdplay|play4u|embed)/i.test(host)) {
    throw new Error("WatchOut feed is not a direct stream");
  }

  const master = await fetchText(streamUrl, PROXY_HEADERS.watchout, 8000);
  if (!master.includes("#EXTM3U")) {
    throw new Error("WatchOut stream is not playable HLS");
  }

  const rewritten = rewritePlaylistThroughProxy(
    master,
    streamUrl,
    "watchout",
    true
  );
  const isMaster = master.includes("#EXT-X-STREAM-INF");

  return {
    provider: "WatchOut",
    streamUrl: signProxyUrl("watchout", streamUrl),
    streamType: "hls",
    masterPlaylist: rewritten,
    subtitles: [],
    audioTracks: isMaster ? parseAudioTracks(master) : [],
  };
}

/* -------------------------------------------------------------------------- */
/* Provider 5 — MeowTV (ticket + enc-dec.app decryption)                       */
/* -------------------------------------------------------------------------- */

function extractMeowStreams(result: any): Array<{ url: string; type?: string }> {
  const out: Array<{ url: string; type?: string }> = [];
  const push = (url: unknown, type?: unknown) => {
    if (typeof url === "string" && url.startsWith("http")) {
      out.push({ url, type: typeof type === "string" ? type : undefined });
    }
  };

  if (typeof result === "string") {
    push(result);
  } else if (result && typeof result === "object") {
    if (typeof result.url === "string") {
      push(result.url, result.type);
    }
    if (Array.isArray(result.sources)) {
      for (const source of result.sources) {
        if (source && typeof source === "object") {
          push(source.url, source.type);
        }
      }
    }
    if (result.stream) {
      if (typeof result.stream === "string") {
        push(result.stream);
      } else if (typeof result.stream === "object") {
        push(result.stream.url, result.stream.type);
      }
    }
  }
  return out;
}

async function resolveMeowTV(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<ProviderResult> {
  const base = "https://api.meowtv.ru";
  const headers: Record<string, string> = {
    "User-Agent": BROWSER_USER_AGENT,
    Origin: "https://meowtv.ru",
    Referer: "https://meowtv.ru/",
    Accept: "application/json, text/plain, */*",
  };

  const ticketResponse = await fetchJson<any>(
    `${base}/streams/ticket`,
    headers,
    7000,
    { method: "POST" }
  );
  const ticket = ticketResponse?.ticket;
  if (!ticket) throw new Error("MeowTV ticket unavailable");

  const servers = ["acme", "english", "dcloud", "tik", "ipcloud"];
  for (const server of servers) {
    try {
      const url =
        mediaType === "tv"
          ? `${base}/streams/tv/${tmdbId}/${season || 1}/${episode || 1}?s=${server}`
          : `${base}/streams/movie/${tmdbId}?s=${server}`;
      const encrypted = await fetchJson<any>(
        url,
        { ...headers, "X-Stream-Ticket": String(ticket) },
        7000
      );
      if (
        !encrypted ||
        (typeof encrypted === "object" &&
          !encrypted.d &&
          !encrypted.url &&
          !encrypted.sources &&
          !encrypted.stream)
      ) {
        continue;
      }

      const decrypted = await fetchJson<any>(
        "https://enc-dec.app/api/dec-meowtv",
        { "Content-Type": "application/json", "User-Agent": BROWSER_USER_AGENT },
        8000,
        { method: "POST", body: JSON.stringify({ data: encrypted }) }
      );
      if (decrypted?.status !== 200) continue;

      const candidates = extractMeowStreams(decrypted.result);
      if (candidates.length === 0) continue;

      const pick = candidates[0];
      const isHls =
        /\.m3u8(\?|$)/i.test(pick.url) || pick.type === "hls";

      return {
        provider: "MeowTV",
        streamUrl: pick.url,
        streamType: isHls ? "hls" : "mp4",
        subtitles: [],
        audioTracks: [],
      };
    } catch {
      // Try the next MeowTV server.
    }
  }

  throw new Error("MeowTV has no stream for this title");
}

/* -------------------------------------------------------------------------- */
/* Provider orchestration                                                      */
/* -------------------------------------------------------------------------- */

interface ProviderContext {
  mediaType: "movie" | "tv";
  tmdbId: string;
  season?: string;
  episode?: string;
}

const PROVIDERS: Record<
  (typeof STREAM_PROVIDER_ORDER)[number],
  {
    label: string;
    supportsTv: boolean;
    resolve: (ctx: ProviderContext) => Promise<ProviderResult>;
  }
> = {
  vixsrc: {
    label: "VixSrc",
    supportsTv: true,
    resolve: (ctx) =>
      resolveVixSrc(ctx.mediaType, ctx.tmdbId, ctx.season, ctx.episode),
  },
  lookmovie: {
    label: "LookMovie",
    supportsTv: false,
    resolve: (ctx) => resolveLookMovie(ctx.mediaType, ctx.tmdbId),
  },
  castle: {
    label: "Castle",
    supportsTv: true,
    resolve: (ctx) =>
      resolveCastle(ctx.mediaType, ctx.tmdbId, ctx.season, ctx.episode),
  },
  watchout: {
    label: "WatchOut",
    supportsTv: true,
    resolve: (ctx) =>
      resolveWatchOut(ctx.mediaType, ctx.tmdbId, ctx.season, ctx.episode),
  },
  meowtv: {
    label: "MeowTV",
    supportsTv: true,
    resolve: (ctx) =>
      resolveMeowTV(ctx.mediaType, ctx.tmdbId, ctx.season, ctx.episode),
  },
};

async function resolveAcrossProviders(
  ctx: ProviderContext,
  exclude: string[]
): Promise<ProviderResult> {
  const excluded = new Set(exclude.map((value) => value.toLowerCase()));
  const order = STREAM_PROVIDER_ORDER.filter((id) => {
    const provider = PROVIDERS[id];
    if (ctx.mediaType === "tv" && !provider.supportsTv) return false;
    return !excluded.has(id);
  });

  const failures: string[] = [];
  for (const id of order) {
    const provider = PROVIDERS[id];
    try {
      const result = await provider.resolve(ctx);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${provider.label}: ${message}`);
    }
  }

  // If every provider was excluded by the client, try the full chain again.
  if (order.length === 0 && excluded.size > 0) {
    return resolveAcrossProviders(ctx, []);
  }

  throw new Error(
    `No playable stream found${failures.length ? `. ${failures.join(" | ")}` : ""}`
  );
}

function cacheKey(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
) {
  return mediaType === "tv"
    ? `tv:${tmdbId}:${season || "1"}:${episode || "1"}`
    : `movie:${tmdbId}`;
}

async function resolveWithCache(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string,
  options?: { refresh?: boolean; exclude?: string[] }
): Promise<ResolvedStream> {
  const key = cacheKey(mediaType, tmdbId, season, episode);
  const now = Date.now();
  const exclude = options?.exclude ?? [];

  if (options?.refresh || exclude.length > 0) {
    streamCache.delete(key);
    inFlight.delete(key);
  }

  const cached = streamCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending.promise;
  }

  const promise = resolveAcrossProviders(
    { mediaType, tmdbId, season, episode },
    exclude
  )
    .then((stream) => {
      const tokenExpiry = Number.isFinite(stream.expiresAt)
        ? (stream.expiresAt as number) - 60_000
        : now + STREAM_CACHE_TTL_MS;
      const expiresAt = Math.min(now + STREAM_CACHE_TTL_MS, tokenExpiry);
      const resolved: ResolvedStream = {
        provider: stream.provider,
        providerId: stream.provider.toLowerCase(),
        streamUrl: stream.streamUrl,
        streamType: stream.streamType,
        masterPlaylist: stream.masterPlaylist,
        subtitles: stream.subtitles,
        audioTracks: stream.audioTracks,
        expiresAt,
      };
      streamCache.set(key, { value: resolved, expiresAt });
      return resolved;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, { promise });
  return promise;
}

export function resolveMovieStream(
  tmdbId: string,
  options?: { refresh?: boolean; exclude?: string[] }
): Promise<ResolvedStream> {
  return resolveWithCache(
    "movie",
    tmdbId,
    undefined,
    undefined,
    options
  );
}

export function resolveTvStream(
  tmdbId: string,
  season: string,
  episode: string,
  options?: { refresh?: boolean; exclude?: string[] }
): Promise<ResolvedStream> {
  return resolveWithCache("tv", tmdbId, season, episode, options);
}

/**
 * Proxy URLs are minted with an origin placeholder so cached streams can be
 * served from any deployment origin; swap it for the request origin here.
 */
export function materializeStream(
  stream: ResolvedStream,
  origin: string
): ResolvedStream {
  return {
    ...stream,
    streamUrl: materializeOrigin(stream.streamUrl, origin),
    masterPlaylist: stream.masterPlaylist
      ? materializeOrigin(stream.masterPlaylist, origin)
      : undefined,
    subtitles: stream.subtitles.map((subtitle) =>
      subtitle.url
        ? { ...subtitle, url: materializeOrigin(subtitle.url, origin) }
        : subtitle
    ),
  };
}
