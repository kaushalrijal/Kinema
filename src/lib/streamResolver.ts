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

export interface AudioOption {
  id: string;
  label: string;
  language: string;
  provider: string;
  providerId: string;
  kind: "hls" | "stream";
  isDefault?: boolean;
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
  activeAudioId?: string;
  preferredAudioLanguage?: string;
  expiresAt: number;
}

interface ProviderResult {
  provider: string;
  streamUrl: string;
  streamType: string;
  masterPlaylist?: string;
  subtitles: SubtitleTrack[];
  audioTracks: AudioTrack[];
  activeAudioId?: string;
  preferredAudioLanguage?: string;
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
  __kinemaExternalSubtitleCache?: Map<
    string,
    { value: SubtitleTrack[]; expiresAt: number }
  >;
  __kinemaAudioDiscoveryCache?: Map<
    string,
    { value: AudioDiscoveryResult; expiresAt: number }
  >;
  __kinemaAudioDiscoveryInFlight?: Map<
    string,
    Promise<AudioDiscoveryResult>
  >;
  __kinemaMeowStreamCache?: Map<
    string,
    { value: MeowStreamInfo; expiresAt: number }
  >;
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
const externalSubtitleCache =
  resolverGlobal.__kinemaExternalSubtitleCache ??
  (resolverGlobal.__kinemaExternalSubtitleCache = new Map<
    string,
    { value: SubtitleTrack[]; expiresAt: number }
  >());
const audioDiscoveryCache =
  resolverGlobal.__kinemaAudioDiscoveryCache ??
  (resolverGlobal.__kinemaAudioDiscoveryCache = new Map<
    string,
    { value: AudioDiscoveryResult; expiresAt: number }
  >());
const audioDiscoveryInFlight =
  resolverGlobal.__kinemaAudioDiscoveryInFlight ??
  (resolverGlobal.__kinemaAudioDiscoveryInFlight = new Map<
    string,
    Promise<AudioDiscoveryResult>
  >());
const meowStreamCache =
  resolverGlobal.__kinemaMeowStreamCache ??
  (resolverGlobal.__kinemaMeowStreamCache = new Map<
    string,
    { value: MeowStreamInfo; expiresAt: number }
  >());

const EXTERNAL_SUBTITLE_TTL_MS = 30 * 60 * 1000;
const AUDIO_DISCOVERY_TTL_MS = 10 * 60 * 1000;
const MEOW_STREAM_CACHE_TTL_MS = 60 * 1000;

/* -------------------------------------------------------------------------- */
/* Language normalization                                                      */
/* -------------------------------------------------------------------------- */

const LANGUAGE_DEFS: Array<[string, string, string[]]> = [
  ["en", "English", ["eng"]],
  ["es", "Spanish", ["spa", "castellano", "espanol", "español"]],
  ["pt", "Portuguese", ["por", "portugues", "português"]],
  ["pt-br", "Portuguese (Brazil)", ["pob", "pb", "pt-br"]],
  ["fr", "French", ["fre", "fra", "francais", "français"]],
  ["de", "German", ["ger", "deu", "deutsch"]],
  ["it", "Italian", ["ita", "italiano"]],
  ["nl", "Dutch", ["dut", "nld", "nederlands"]],
  ["ru", "Russian", ["rus", "russkiy"]],
  ["uk", "Ukrainian", ["ukr", "ukrainian"]],
  ["pl", "Polish", ["pol", "polski"]],
  ["cs", "Czech", ["cze", "ces", "cestina", "čeština"]],
  ["sk", "Slovak", ["slo", "slk", "slovencina"]],
  ["hu", "Hungarian", ["hun", "magyar"]],
  ["ro", "Romanian", ["rum", "ron", "romana"]],
  ["bg", "Bulgarian", ["bul", "bulgarian"]],
  ["el", "Greek", ["gre", "ell", "greek"]],
  ["tr", "Turkish", ["tur", "turkce", "türkçe"]],
  ["ar", "Arabic", ["ara", "arabic"]],
  ["he", "Hebrew", ["heb", "hebrew"]],
  ["fa", "Persian", ["per", "fas", "farsi", "persian"]],
  ["hi", "Hindi", ["hin", "hindi"]],
  ["bn", "Bengali", ["ben", "bengali"]],
  ["ta", "Tamil", ["tam", "tamil"]],
  ["te", "Telugu", ["tel", "telugu"]],
  ["ml", "Malayalam", ["mal", "malayalam"]],
  ["kn", "Kannada", ["kan", "kannada"]],
  ["mr", "Marathi", ["mar", "marathi"]],
  ["gu", "Gujarati", ["guj", "gujarati"]],
  ["pa", "Punjabi", ["pan", "punjabi"]],
  ["ur", "Urdu", ["urd", "urdu"]],
  ["ne", "Nepali", ["nep", "nepali"]],
  ["si", "Sinhala", ["sin", "sinhala"]],
  ["id", "Indonesian", ["ind", "indonesian", "bahasa indonesia"]],
  ["ms", "Malay", ["may", "msa", "malay", "bahasa melayu"]],
  ["vi", "Vietnamese", ["vie", "vietnamese"]],
  ["th", "Thai", ["tha", "thai"]],
  ["fil", "Filipino", ["tl", "tagalog", "filipino"]],
  ["ja", "Japanese", ["jpn", "japanese"]],
  ["ko", "Korean", ["kor", "korean"]],
  ["zh", "Chinese", ["chi", "zho", "zhc", "zhe", "chinese", "mandarin"]],
  ["zh-hant", "Chinese (Traditional)", ["zht", "zh-tw", "zh-hk"]],
  ["zh-hans", "Chinese (Simplified)", ["zh-cn", "zh-sg"]],
  ["sv", "Swedish", ["swe", "swedish"]],
  ["da", "Danish", ["dan", "danish"]],
  ["no", "Norwegian", ["nor", "norwegian", "norsk"]],
  ["fi", "Finnish", ["fin", "finnish", "suomi"]],
  ["is", "Icelandic", ["ice", "isl", "icelandic"]],
  ["et", "Estonian", ["est", "estonian"]],
  ["lv", "Latvian", ["lav", "latvian"]],
  ["lt", "Lithuanian", ["lit", "lithuanian"]],
  ["sl", "Slovenian", ["slv", "slovenian"]],
  ["hr", "Croatian", ["hrv", "scr", "croatian"]],
  ["sr", "Serbian", ["srp", "scc", "serbian"]],
  ["bs", "Bosnian", ["bos", "bosnian"]],
  ["mk", "Macedonian", ["mac", "mkd", "macedonian"]],
  ["sq", "Albanian", ["alb", "sqi", "albanian"]],
  ["hy", "Armenian", ["arm", "hye", "armenian"]],
  ["ka", "Georgian", ["geo", "kat", "georgian"]],
  ["az", "Azerbaijani", ["aze", "azerbaijani"]],
  ["kk", "Kazakh", ["kaz", "kazakh"]],
  ["ky", "Kyrgyz", ["kir", "kyrgyz"]],
  ["uz", "Uzbek", ["uzb", "uzbek"]],
  ["be", "Belarusian", ["bel", "belarusian"]],
  ["ca", "Catalan", ["cat", "catalan", "valencian"]],
  ["eu", "Basque", ["baq", "eus", "basque"]],
  ["gl", "Galician", ["glg", "galician"]],
  ["af", "Afrikaans", ["afr", "afrikaans"]],
  ["sw", "Swahili", ["swa", "swahili", "kiswahili"]],
  ["am", "Amharic", ["amh", "amharic"]],
  ["my", "Burmese", ["bur", "mya", "burmese"]],
  ["km", "Khmer", ["khm", "khmer"]],
  ["lo", "Lao", ["lao", "lao"]],
  ["mn", "Mongolian", ["mon", "mongolian"]],
  ["la", "Latin", ["lat", "latin"]],
  ["ga", "Irish", ["gle", "irish"]],
  ["cy", "Welsh", ["wel", "cym", "welsh"]],
  ["mt", "Maltese", ["mlt", "maltese"]],
  ["lb", "Luxembourgish", ["ltz", "luxembourgish"]],
  ["bs", "Bosnian", ["bosnian"]],
  ["und", "Original", ["auto", "original", "unknown", "ost"]],
];

const languageLookup = new Map<string, { code: string; name: string }>();
for (const [code, name, aliases] of LANGUAGE_DEFS) {
  const entry = { code, name };
  languageLookup.set(code, entry);
  languageLookup.set(name.toLowerCase(), entry);
  for (const alias of aliases) languageLookup.set(alias.toLowerCase(), entry);
}

export function normalizeLanguage(raw: string): { code: string; name: string } {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  if (!cleaned) return { code: "", name: "" };

  const direct = languageLookup.get(cleaned);
  if (direct) return direct;

  const base = cleaned.split("-")[0];
  const baseMatch = languageLookup.get(base);
  if (baseMatch) {
    if (cleaned.length > base.length && /^[a-z]{2}-[a-z0-9]+$/.test(cleaned)) {
      return {
        code: cleaned,
        name: `${baseMatch.name} (${cleaned
          .slice(base.length + 1)
          .toUpperCase()})`,
      };
    }
    return baseMatch;
  }

  try {
    const display = new Intl.DisplayNames(["en"], { type: "language" }).of(
      cleaned
    );
    if (display && display.toLowerCase() !== cleaned) {
      return { code: cleaned, name: display };
    }
  } catch {
    // Unknown language code — fall through to the raw code.
  }

  return { code: cleaned, name: cleaned.toUpperCase() };
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "audio"
  );
}

function normalizeTitle(value: string) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function titleMatchesMeta(candidate: string, meta: TmdbMeta) {
  const normalized = normalizeTitle(candidate);
  if (!normalized) return false;
  return meta.titles.some((title) => normalizeTitle(title) === normalized);
}

function yearFromTimestamp(value: unknown) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return undefined;
  // Castle timestamps are epoch milliseconds (including pre-1973 films, whose
  // values are below 1e11).
  const year = new Date(timestamp).getUTCFullYear();
  return Number.isFinite(year) && year > 1800 ? year : undefined;
}

function hlsOptionId(providerId: string, track: AudioTrack) {
  const norm = normalizeLanguage(track.language || track.label);
  return `${providerId}:hls:${norm.code || slugify(track.label)}`;
}

function hlsOptionsFromTracks(
  providerId: string,
  provider: string,
  tracks: AudioTrack[]
): AudioOption[] {
  const seen = new Set<string>();
  const options: AudioOption[] = [];
  for (const track of tracks) {
    const id = hlsOptionId(providerId, track);
    if (seen.has(id)) continue;
    seen.add(id);
    const norm = normalizeLanguage(track.language || track.label);
    options.push({
      id,
      label: track.label || norm.name || norm.code.toUpperCase(),
      language: norm.code,
      provider,
      providerId,
      kind: "hls",
      isDefault: track.isDefault,
    });
  }
  return options;
}

function pickPreferredHlsAudio(tracks: AudioTrack[]): AudioTrack | undefined {
  return (
    tracks.find(
      (track) =>
        /^(en|eng)$/i.test(track.language || "") ||
        /^english\b/i.test(track.label || "")
    ) ??
    tracks.find((track) => track.isDefault) ??
    tracks[0]
  );
}

function timeoutSignal(timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeout),
  };
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function settleBefore<T>(promise: Promise<T>, deadline: number, fallback: T) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return Promise.resolve(fallback);
  return new Promise<T>((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(fallback), remaining);
    promise.then(finish, () => finish(fallback));
  });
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

export async function getTmdbMeta(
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

      const audioTracks = parseAudioTracks(playlist);
      const preferredAudio = pickPreferredHlsAudio(audioTracks);

      return {
        provider: "VixSrc",
        streamUrl: playlistUrl,
        streamType: "hls",
        masterPlaylist: rewriteMasterPlaylist(playlist, playlistUrl),
        subtitles: parseSubtitleTracks(playlist),
        audioTracks,
        activeAudioId: preferredAudio
          ? hlsOptionId("vixsrc", preferredAudio)
          : undefined,
        preferredAudioLanguage: preferredAudio
          ? normalizeLanguage(preferredAudio.language || preferredAudio.label).code
          : undefined,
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

  const exactIdMatches: any[] = [];
  const exactTitleMatches: any[] = [];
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
      if (matchesId) {
        exactIdMatches.push(item);
        continue;
      }
      // Search by name is only a fallback for entries without a TMDB id;
      // require an exact title and matching release year so remakes never
      // resolve to the wrong film.
      if (item.tmdb_prefix || item.tmdb_id) continue;
      const candidateTitle = normalizeTitle(String(item.title || ""));
      if (!candidateTitle || candidateTitle !== normalizeTitle(title)) continue;
      const itemYear =
        Number(item.year) ||
        yearFromTimestamp(item.date) ||
        yearFromTimestamp(item.release_date);
      if (
        meta.year &&
        itemYear &&
        Math.abs(itemYear - meta.year) > 1
      ) {
        continue;
      }
      exactTitleMatches.push(item);
    }
    if (exactIdMatches.length > 0) break;
  }

  const matched = exactIdMatches[0] ?? exactTitleMatches[0] ?? null;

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

interface CastleContext {
  securityKey: string;
  currentMovieId: string;
  episodeId: string;
  tracks: any[];
  videoParams: URLSearchParams;
  subtitles: SubtitleTrack[];
}

async function loadCastleContext(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<CastleContext> {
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

  const searchQueries: string[] = [];
  const addQuery = (value: string) => {
    const query = value.trim();
    if (query && !searchQueries.includes(query)) searchQueries.push(query);
  };
  if (meta.year) addQuery(`${meta.title} ${meta.year}`);
  addQuery(meta.title);
  for (const title of meta.titles.slice(1, 3)) {
    if (meta.year) addQuery(`${title} ${meta.year}`);
    addQuery(title);
  }

  const castleTypeMatches = (row: any) => {
    const typeName = String(row?.movieTypeName || "").toLowerCase();
    const typeId = Number(row?.movieType);
    if (mediaType === "movie") {
      if (typeName) return /movie/.test(typeName) && !/tv|show|drama/.test(typeName);
      return typeId === 2;
    }
    if (typeName) {
      return /tv|show|series|drama/.test(typeName) && !/movie/.test(typeName);
    }
    return typeId === 1 || typeId === 4;
  };

  const castleYearAllowed = (year: number | undefined) => {
    if (!meta.year || !year) return true;
    if (mediaType === "movie") return Math.abs(year - meta.year) <= 1;
    // Castle's publishTime is the catalogue publish date for shows, which can
    // be several years after the original air date. Keep a generous window,
    // but reject same-titled shows from a completely different era.
    return year >= meta.year - 1 && year <= meta.year + 10;
  };

  const seenCandidateIds = new Set<string>();
  const candidates: Array<{ row: any; score: number }> = [];
  for (const keyword of searchQueries) {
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
    let rows: any[] = [];
    try {
      const search = await castleDecryptedRequest(
        `${CASTLE_BASE}/film-api/v1.1.0/movie/searchByKeyword?${searchParams.toString()}`,
        securityKey
      );
      const searchData = castleDataBlock(search);
      rows = Array.isArray(searchData?.rows) ? searchData.rows : [];
    } catch {
      rows = [];
    }

    for (const row of rows) {
      const id = String(
        row?.id ?? row?.redirectId ?? row?.redirectIdStr ?? ""
      );
      if (!id || seenCandidateIds.has(id)) continue;
      const candidateTitle = String(row?.title || row?.name || "");
      if (!titleMatchesMeta(candidateTitle, meta)) continue;
      if (!castleTypeMatches(row)) continue;
      const candidateYear = yearFromTimestamp(row?.publishTime);
      if (!castleYearAllowed(candidateYear)) continue;
      let score = 100;
      if (normalizeTitle(candidateTitle) === normalizeTitle(meta.title)) {
        score += 20;
      }
      if (meta.year && candidateYear) {
        score -= Math.min(Math.abs(candidateYear - meta.year), 20);
      }
      candidates.push({ row, score });
      seenCandidateIds.add(id);
    }
    if (candidates.length > 0) break;
  }

  if (candidates.length === 0) {
    throw new Error("Castle found no matching title");
  }

  candidates.sort((a, b) => b.score - a.score);
  let currentMovieId = "";
  let details: any = null;
  for (const candidate of candidates.slice(0, 4)) {
    const candidateId = String(
      candidate.row?.id ??
        candidate.row?.redirectId ??
        candidate.row?.redirectIdStr ??
        ""
    );
    if (!candidateId) continue;
    const detailsParams = new URLSearchParams({
      channel: CASTLE_CHANNEL,
      clientType: CASTLE_CLIENT,
      lang: CASTLE_LANG,
      movieId: candidateId,
      packageName: CASTLE_PACKAGE,
    });
    let candidateDetails: any;
    try {
      candidateDetails = castleDataBlock(
        await castleDecryptedRequest(
          `${CASTLE_BASE}/film-api/v1.9.9/movie?${detailsParams.toString()}`,
          securityKey
        )
      );
    } catch {
      continue;
    }
    const detailTitle = String(candidateDetails?.title || "");
    const detailOriginalTitle = String(candidateDetails?.originalTitle || "");
    if (
      !titleMatchesMeta(detailTitle, meta) &&
      !titleMatchesMeta(detailOriginalTitle, meta)
    ) {
      continue;
    }
    if (!castleTypeMatches(candidateDetails)) continue;
    if (!castleYearAllowed(yearFromTimestamp(candidateDetails?.publishTime))) {
      continue;
    }
    currentMovieId = candidateId;
    details = candidateDetails;
    break;
  }

  if (!currentMovieId || !details) {
    throw new Error("Castle found no matching title");
  }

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

  return {
    securityKey,
    currentMovieId,
    episodeId,
    tracks,
    videoParams,
    subtitles,
  };
}

function castleExtractVideoUrl(videoResponse: any): string | null {
  const data = castleDataBlock(videoResponse);
  if (!data) return null;
  if (Array.isArray(data.videos)) {
    const withUrl = data.videos.filter(
      (video: any) => typeof video?.url === "string" && video.url
    );
    // Prefer the highest resolution entry that actually carries a URL.
    withUrl.sort((a: any, b: any) => {
      const ra = Number(
        String(a?.resolutionDescription || "").match(/\d+/)?.[0] || 0
      );
      const rb = Number(
        String(b?.resolutionDescription || "").match(/\d+/)?.[0] || 0
      );
      return rb - ra;
    });
    if (withUrl.length > 0) return withUrl[0].url;
  }
  if (typeof data.videoUrl === "string" && data.videoUrl) {
    return data.videoUrl;
  }
  return null;
}

async function castleRequestVideo(
  context: CastleContext,
  languageId?: string
): Promise<string | null> {
  const body: Record<string, unknown> = {
    mode: "1",
    appMarket: "GuanWang",
    clientType: CASTLE_CLIENT,
    woolUser: "false",
    apkSignKey: "ED0955EB04E67A1D9F3305B95454FED485261475",
    androidVersion: "13",
    movieId: context.currentMovieId,
    episodeId: context.episodeId,
    isNewUser: "true",
    resolution: "2",
    packageName: CASTLE_PACKAGE,
  };
  if (languageId) body.languageId = languageId;

  const videoData = await castleDecryptedRequest(
    `${CASTLE_BASE}/film-api/v2.0.1/movie/getVideo2?${context.videoParams.toString()}`,
    context.securityKey,
    { method: "POST", body }
  );
  return castleExtractVideoUrl(videoData);
}

async function resolveCastle(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string,
  preferredLanguageId?: string
): Promise<ProviderResult> {
  const context = await loadCastleContext(mediaType, tmdbId, season, episode);
  const { tracks, subtitles } = context;

  let streamUrl: string | null = null;
  let usedLanguageId: string | undefined;
  let usedTrack: any = null;

  if (preferredLanguageId) {
    const track = tracks.find(
      (entry) =>
        String(entry?.languageId) === String(preferredLanguageId) &&
        entry?.existIndividualVideo
    );
    if (!track) {
      throw new Error("That Castle audio track is not available");
    }
    streamUrl = await castleRequestVideo(context, String(preferredLanguageId));
    if (!streamUrl) {
      throw new Error("Castle could not load that audio track");
    }
    usedLanguageId = String(preferredLanguageId);
    usedTrack = track;
  } else {
    const triedLanguages = new Set<string>();
    for (const track of tracks) {
      if (!track?.existIndividualVideo || !track?.languageId) continue;
      const languageId = String(track.languageId);
      if (triedLanguages.has(languageId)) continue;
      triedLanguages.add(languageId);
      try {
        const candidate = await castleRequestVideo(context, languageId);
        if (candidate) {
          streamUrl = candidate;
          usedLanguageId = languageId;
          usedTrack = track;
          break;
        }
      } catch {
        // Try the next language track.
      }
    }

    if (!streamUrl) {
      streamUrl = await castleRequestVideo(context);
    }
  }

  if (!streamUrl) throw new Error("Castle returned no playable stream");

  const norm = normalizeLanguage(
    usedTrack?.languageCode || usedTrack?.languageName || ""
  );
  const audioTracks: AudioTrack[] = usedTrack
    ? [
        {
          label: String(usedTrack.languageName || norm.name || "Original"),
          language: norm.code,
          isDefault: true,
        },
      ]
    : [];

  return {
    provider: "Castle",
    // Segments require an api.hlowb.com Referer, so play through the proxy.
    streamUrl: signProxyUrl("castle", streamUrl),
    streamType: "hls",
    subtitles,
    audioTracks,
    activeAudioId: usedLanguageId ? `castle:${usedLanguageId}` : undefined,
  };
}

async function discoverCastleAudio(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<AudioOption[]> {
  const context = await loadCastleContext(mediaType, tmdbId, season, episode);
  const seen = new Set<string>();
  const options: AudioOption[] = [];
  for (const track of context.tracks) {
    if (!track?.existIndividualVideo || !track?.languageId) continue;
    const languageId = String(track.languageId);
    if (seen.has(languageId)) continue;
    seen.add(languageId);
    const norm = normalizeLanguage(
      track.languageCode || track.languageName || ""
    );
    options.push({
      id: `castle:${languageId}`,
      label: String(track.languageName || norm.name || "Audio"),
      language: norm.code,
      provider: "Castle",
      providerId: "castle",
      kind: "stream",
    });
  }
  return options;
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
  const audioTracks = isMaster ? parseAudioTracks(master) : [];
  const preferredAudio = pickPreferredHlsAudio(audioTracks);

  return {
    provider: "WatchOut",
    streamUrl: signProxyUrl("watchout", streamUrl),
    streamType: "hls",
    masterPlaylist: rewritten,
    subtitles: isMaster ? parseSubtitleTracks(master) : [],
    audioTracks,
    activeAudioId: preferredAudio
      ? hlsOptionId("watchout", preferredAudio)
      : undefined,
    preferredAudioLanguage: preferredAudio
      ? normalizeLanguage(preferredAudio.language || preferredAudio.label).code
      : undefined,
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

const MEOWTV_BASE = "https://api.meowtv.ru";
const MEOWTV_SERVERS = ["english", "acme", "dcloud", "tik"];
const MEOWTV_TICKET_TIMEOUT_MS = 5000;
const MEOWTV_STREAM_TIMEOUT_MS = 8000;
const MEOWTV_DECRYPT_TIMEOUT_MS = 12000;
// Bound the time the audio menu and audio switch can wait on MeowTV's
// external services (ticket + stream + decrypt) so a slow upstream cannot
// leave the UI stuck in a searching/switching state.
const MEOWTV_DISCOVERY_BUDGET_MS = 12000;
const MEOWTV_RESOLVE_ATTEMPT_TIMEOUT_MS = 12000;
const MEOWTV_RESOLVE_BUDGET_MS = 22000;
const MEOWTV_HEADERS: Record<string, string> = {
  "User-Agent": BROWSER_USER_AGENT,
  Origin: "https://meowtv.ru",
  Referer: "https://meowtv.ru/",
  Accept: "application/json, text/plain, */*",
};

interface MeowStreamInfo {
  url: string;
  isHls: boolean;
  language: string;
  referer: string;
}

async function fetchMeowTicket() {
  const ticketResponse = await fetchJson<any>(
    `${MEOWTV_BASE}/streams/ticket`,
    MEOWTV_HEADERS,
    MEOWTV_TICKET_TIMEOUT_MS,
    { method: "POST" }
  );
  const ticket = ticketResponse?.ticket;
  if (!ticket) throw new Error("MeowTV ticket unavailable");
  return String(ticket);
}

function meowStreamCacheKey(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season: string | undefined,
  episode: string | undefined,
  server: string
) {
  return `${mediaType}:${tmdbId}:${season || ""}:${episode || ""}:${server}`;
}

async function fetchMeowServerStream(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season: string | undefined,
  episode: string | undefined,
  server: string
): Promise<MeowStreamInfo> {
  const cacheKey = meowStreamCacheKey(
    mediaType,
    tmdbId,
    season,
    episode,
    server
  );
  const cached = meowStreamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const ticket = await fetchMeowTicket();

  const url =
    mediaType === "tv"
      ? `${MEOWTV_BASE}/streams/tv/${tmdbId}/${season || 1}/${episode || 1}?s=${server}`
      : `${MEOWTV_BASE}/streams/movie/${tmdbId}?s=${server}`;
  const encryptedText = await fetchText(
    url,
    { ...MEOWTV_HEADERS, "X-Stream-Ticket": String(ticket) },
    MEOWTV_STREAM_TIMEOUT_MS
  );
  let encrypted: any;
  try {
    encrypted = JSON.parse(encryptedText);
  } catch {
    throw new Error("MeowTV returned an invalid response");
  }
  if (
    !encrypted ||
    (typeof encrypted === "object" &&
      !encrypted.d &&
      !encrypted.url &&
      !encrypted.sources &&
      !encrypted.stream)
  ) {
    throw new Error("MeowTV returned no stream");
  }

  const decrypted = await fetchJson<any>(
    "https://enc-dec.app/api/dec-meowtv",
    { "Content-Type": "application/json", "User-Agent": BROWSER_USER_AGENT },
    MEOWTV_DECRYPT_TIMEOUT_MS,
    { method: "POST", body: JSON.stringify({ data: encrypted }) }
  );
  if (decrypted?.status !== 200) throw new Error("MeowTV decryption failed");

  const candidates = extractMeowStreams(decrypted.result);
  if (candidates.length === 0) throw new Error("MeowTV returned no stream");

  const pick = candidates[0];
  const headers =
    decrypted.result && typeof decrypted.result === "object"
      ? decrypted.result.headers
      : null;
  const referer =
    headers && typeof headers === "object"
      ? String(headers.Referer || headers.referer || "")
      : "";
  const language =
    decrypted.result && typeof decrypted.result === "object"
      ? String(decrypted.result.language || "")
      : "";

  const info: MeowStreamInfo = {
    url: pick.url,
    isHls: /\.m3u8(\?|$)/i.test(pick.url) || pick.type === "hls",
    language,
    referer,
  };
  // Reuse the decrypted stream for a recent audio-menu selection so opening
  // the menu and then switching audio does not repeat ticket/decrypt calls.
  meowStreamCache.set(cacheKey, {
    value: info,
    expiresAt: Date.now() + MEOW_STREAM_CACHE_TTL_MS,
  });
  return info;
}

async function resolveMeowTV(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string,
  preferredServer?: string
): Promise<ProviderResult> {
  const servers = preferredServer ? [preferredServer] : MEOWTV_SERVERS;
  const attemptsPerServer = preferredServer ? 2 : 1;
  const deadline = Date.now() + MEOWTV_RESOLVE_BUDGET_MS;

  for (const server of servers) {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < attemptsPerServer; attempt += 1) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      try {
        const info = await withTimeout(
          fetchMeowServerStream(
            mediaType,
            tmdbId,
            season,
            episode,
            server
          ),
          Math.min(MEOWTV_RESOLVE_ATTEMPT_TIMEOUT_MS, remaining),
          "MeowTV request timed out"
        );
        const isAuto = /^auto$/i.test(info.language);
        const norm = normalizeLanguage(info.language);
        const label = isAuto
          ? "Original (Auto)"
          : info.language || norm.name || "Original";

        return {
          provider: "MeowTV",
          streamUrl: signProxyUrl("meowtv", info.url, info.referer),
          streamType: info.isHls ? "hls" : "mp4",
          subtitles: [],
          audioTracks: [
            {
              label,
              language: isAuto ? "und" : norm.code,
              isDefault: true,
            },
          ],
          activeAudioId: `meowtv:${server}`,
        };
      } catch (error) {
        lastError = error;
      }
    }
    if (preferredServer) {
      throw lastError instanceof Error
        ? lastError
        : new Error("MeowTV audio source unavailable");
    }
    if (Date.now() >= deadline) break;
    // Try the next MeowTV server.
  }

  throw new Error("MeowTV has no stream for this title");
}

async function discoverMeowAudio(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<AudioDiscoveryResult> {
  const fetchOption = async (
    server: string
  ): Promise<AudioOption | null> => {
    try {
      const info = await fetchMeowServerStream(
        mediaType,
        tmdbId,
        season,
        episode,
        server
      );
      const isAuto = /^auto$/i.test(info.language);
      const norm = normalizeLanguage(info.language);
      return {
        id: `meowtv:${server}`,
        label: isAuto
          ? "Original (Auto)"
          : info.language || norm.name || "Original",
        language: isAuto ? "und" : norm.code,
        provider: "MeowTV",
        providerId: "meowtv",
        kind: "stream",
      };
    } catch {
      return null;
    }
  };

  const start = Date.now();
  const deadline = start + MEOWTV_DISCOVERY_BUDGET_MS;
  // Give the parallel first pass most of the budget, leaving a short window
  // to retry a missed server one at a time with a fresh ticket.
  const firstDeadline = start + Math.round(MEOWTV_DISCOVERY_BUDGET_MS * 0.6);
  const firstPass = await Promise.all(
    MEOWTV_SERVERS.map((server) =>
      settleBefore(fetchOption(server), firstDeadline, null)
    )
  );
  const options = firstPass.filter(
    (option): option is AudioOption => Boolean(option)
  );
  let failures = 0;
  // Retry missed servers one at a time with fresh tickets while there is time
  // left, rather than firing a second wave that overloads the ticket/decrypt
  // services or stretches the response past the menu timeout.
  for (let index = 0; index < MEOWTV_SERVERS.length; index += 1) {
    if (firstPass[index]) continue;
    if (deadline - Date.now() < 1000) {
      failures += 1;
      continue;
    }
    const retry = await settleBefore(
      fetchOption(MEOWTV_SERVERS[index]),
      deadline,
      null
    );
    if (retry) options.push(retry);
    else failures += 1;
  }
  return { options, complete: failures === 0 };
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

/* -------------------------------------------------------------------------- */
/* External subtitles (OpenSubtitles v3 via Stremio)                           */
/* -------------------------------------------------------------------------- */

async function getExternalSubtitles(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string
): Promise<SubtitleTrack[]> {
  const key = cacheKey(mediaType, tmdbId, season, episode);
  const now = Date.now();
  const cached = externalSubtitleCache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;

  const meta = await getTmdbMeta(mediaType, tmdbId);
  if (!meta?.imdbId) return [];

  const url =
    mediaType === "tv"
      ? `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(
          meta.imdbId
        )}:${encodeURIComponent(season || "1")}:${encodeURIComponent(
          episode || "1"
        )}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(
          meta.imdbId
        )}.json`;

  try {
    const data = await fetchJson<any>(
      url,
      { Accept: "application/json" },
      6000
    );
    const items: any[] = Array.isArray(data?.subtitles) ? data.subtitles : [];
    const best = new Map<string, { item: any; score: number }>();

    for (const item of items) {
      const subUrl = typeof item?.url === "string" ? item.url : "";
      if (!subUrl.startsWith("http")) continue;
      const norm = normalizeLanguage(
        String(item?.lang || item?.language || item?.subLanguageID || "")
      );
      if (!norm.code) continue;
      const grade = Number(item?.g ?? item?.grade ?? 0) || 0;
      const encoding = String(item?.SubEncoding || "");
      const metaText = `${item?.subtitleFileName || ""} ${
        item?.movieReleaseName || ""
      }`.toLowerCase();
      let score =
        grade * 10 +
        (/utf-?8/i.test(encoding) ? 8 : 0) +
        (item?.m === "i" ? 1 : 0);
      // Prefer complete standard subtitles over forced/SDH/cam variants when
      // both exist for the same language.
      if (/forced/.test(metaText)) score -= 30;
      if (/\bsdh\b|\[sdh\]|\.sdh\b/.test(metaText)) score -= 3;
      if (/\b(cam|hdcam|ts|telesync)\b/.test(metaText)) score -= 20;
      const existing = best.get(norm.code);
      if (!existing || score > existing.score) {
        best.set(norm.code, { item, score });
      }
    }

    const tracks: SubtitleTrack[] = Array.from(best.keys())
      .map((code) => {
        const entry = best.get(code)!;
        const norm = normalizeLanguage(code);
        return {
          label: norm.name || code.toUpperCase(),
          language: code,
          isDefault: false,
          url: signProxyUrl("subtitle", entry.item.url),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));

    externalSubtitleCache.set(key, {
      value: tracks,
      expiresAt: now + EXTERNAL_SUBTITLE_TTL_MS,
    });
    return tracks;
  } catch {
    externalSubtitleCache.set(key, {
      value: [],
      expiresAt: now + 60_000,
    });
    return [];
  }
}

function mergeSubtitles(
  providerSubtitles: SubtitleTrack[],
  externalSubtitles: SubtitleTrack[]
): SubtitleTrack[] {
  const seen = new Set<string>();
  const merged: SubtitleTrack[] = [];

  // OpenSubtitles tracks are complete UTF-8 files served through our proxy
  // and are usually better synced than provider-embedded HLS subtitle packs,
  // so prefer them per language and keep provider tracks only as fallback.
  for (const subtitle of externalSubtitles) {
    const norm = normalizeLanguage(subtitle.language || subtitle.label);
    if (!norm.code || seen.has(norm.code)) continue;
    seen.add(norm.code);
    merged.push(subtitle);
  }
  for (const subtitle of providerSubtitles) {
    const norm = normalizeLanguage(subtitle.language || subtitle.label);
    if (!norm.code || seen.has(norm.code)) continue;
    seen.add(norm.code);
    merged.push(subtitle);
  }
  return merged;
}

/* -------------------------------------------------------------------------- */
/* Audio option resolution and discovery                                       */
/* -------------------------------------------------------------------------- */

interface ParsedAudioRequest {
  providerId: string;
  kind: "hls" | "stream";
  language?: string;
  server?: string;
  languageId?: string;
}

function parseAudioRequest(audio?: string): ParsedAudioRequest | null {
  if (!audio) return null;
  if (audio.startsWith("meowtv:")) {
    return {
      providerId: "meowtv",
      kind: "stream",
      server: audio.slice("meowtv:".length),
    };
  }
  if (audio.startsWith("castle:")) {
    return {
      providerId: "castle",
      kind: "stream",
      languageId: audio.slice("castle:".length),
    };
  }
  const hlsMatch = audio.match(/^(vixsrc|watchout):hls:(.+)$/);
  if (hlsMatch) {
    return {
      providerId: hlsMatch[1],
      kind: "hls",
      language: hlsMatch[2],
    };
  }
  return null;
}

async function resolveForAudioRequest(
  ctx: ProviderContext,
  request: ParsedAudioRequest
): Promise<ProviderResult> {
  let result: ProviderResult;
  switch (request.providerId) {
    case "vixsrc":
      result = await resolveVixSrc(
        ctx.mediaType,
        ctx.tmdbId,
        ctx.season,
        ctx.episode
      );
      break;
    case "watchout":
      result = await resolveWatchOut(
        ctx.mediaType,
        ctx.tmdbId,
        ctx.season,
        ctx.episode
      );
      break;
    case "castle":
      result = await resolveCastle(
        ctx.mediaType,
        ctx.tmdbId,
        ctx.season,
        ctx.episode,
        request.languageId
      );
      break;
    case "meowtv":
      result = await resolveMeowTV(
        ctx.mediaType,
        ctx.tmdbId,
        ctx.season,
        ctx.episode,
        request.server
      );
      break;
    default:
      throw new Error("That audio source is not available");
  }

  if (request.kind === "hls") {
    return {
      ...result,
      preferredAudioLanguage:
        request.language || result.preferredAudioLanguage,
      activeAudioId: `${request.providerId}:hls:${request.language || ""}`,
    };
  }
  return result;
}

export interface AudioDiscoveryResult {
  options: AudioOption[];
  complete: boolean;
}

async function discoverHlsProviderAudio(
  providerId: "vixsrc" | "watchout",
  provider: string,
  ctx: ProviderContext
): Promise<AudioOption[]> {
  const result =
    providerId === "vixsrc"
      ? await resolveVixSrc(
          ctx.mediaType,
          ctx.tmdbId,
          ctx.season,
          ctx.episode
        )
      : await resolveWatchOut(
          ctx.mediaType,
          ctx.tmdbId,
          ctx.season,
          ctx.episode
        );
  return hlsOptionsFromTracks(providerId, provider, result.audioTracks || []);
}

export async function discoverAudioOptions(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string,
  scope?: { only?: string; exclude?: string[]; refresh?: boolean }
): Promise<AudioDiscoveryResult> {
  const only = scope?.only?.trim().toLowerCase() || "";
  const excluded = new Set(
    (scope?.exclude || []).map((value) => value.trim().toLowerCase()).filter(Boolean)
  );
  const scopeSuffix = only
    ? `|only:${only}`
    : excluded.size > 0
      ? `|exclude:${Array.from(excluded).sort().join(",")}`
      : "";
  const key = `${cacheKey(mediaType, tmdbId, season, episode)}${scopeSuffix}`;
  if (scope?.refresh) {
    audioDiscoveryCache.delete(key);
    audioDiscoveryInFlight.delete(key);
  }
  const now = Date.now();
  const cached = audioDiscoveryCache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;

  const pending = audioDiscoveryInFlight.get(key);
  if (pending) return pending;

  const ctx: ProviderContext = { mediaType, tmdbId, season, episode };
  const include = (id: string) =>
    (!only || only === id) && !excluded.has(id);
  const safe = (
    promise: Promise<AudioOption[]>
  ): Promise<AudioDiscoveryResult> =>
    promise.then(
      (options) => ({ options, complete: true }),
      () => ({ options: [], complete: false })
    );
  const tasks: Promise<AudioDiscoveryResult>[] = [];
  if (include("vixsrc")) {
    tasks.push(
      safe(discoverHlsProviderAudio("vixsrc", "VixSrc", ctx))
    );
  }
  if (include("castle")) {
    tasks.push(
      safe(discoverCastleAudio(mediaType, tmdbId, season, episode))
    );
  }
  if (include("watchout")) {
    tasks.push(
      safe(discoverHlsProviderAudio("watchout", "WatchOut", ctx))
    );
  }
  if (include("meowtv")) {
    tasks.push(discoverMeowAudio(mediaType, tmdbId, season, episode));
  }

  const promise = (async () => {
    const settled = await Promise.allSettled(tasks);

    const providerRank: Record<string, number> = {
      vixsrc: 0,
      castle: 1,
      watchout: 2,
      meowtv: 3,
    };
    let hadFailure = false;
    const seen = new Set<string>();
    const options: AudioOption[] = [];
    for (const result of settled) {
      if (result.status !== "fulfilled") {
        hadFailure = true;
        continue;
      }
      if (!result.value.complete) hadFailure = true;
      for (const option of result.value.options) {
        if (seen.has(option.id)) continue;
        seen.add(option.id);
        options.push(option);
      }
    }
    options.sort(
      (a, b) =>
        a.label.localeCompare(b.label) ||
        (providerRank[a.providerId] ?? 9) -
          (providerRank[b.providerId] ?? 9)
    );
    // A partial or empty discovery (a provider timed out or failed) must not
    // stick around for the full TTL, otherwise a single blip hides that
    // provider's languages for minutes.
    const shouldCacheBriefly = hadFailure || options.length === 0;
    const result: AudioDiscoveryResult = {
      options,
      complete: !shouldCacheBriefly,
    };
    audioDiscoveryCache.set(key, {
      value: result,
      expiresAt:
        Date.now() + (shouldCacheBriefly ? 20_000 : AUDIO_DISCOVERY_TTL_MS),
    });
    return result;
  })().finally(() => {
    audioDiscoveryInFlight.delete(key);
  });

  audioDiscoveryInFlight.set(key, promise);
  return promise;
}

async function resolveWithCache(
  mediaType: "movie" | "tv",
  tmdbId: string,
  season?: string,
  episode?: string,
  options?: { refresh?: boolean; exclude?: string[]; audio?: string }
): Promise<ResolvedStream> {
  const baseKey = cacheKey(mediaType, tmdbId, season, episode);
  const key = options?.audio ? `${baseKey}|audio:${options.audio}` : baseKey;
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

  const ctx: ProviderContext = { mediaType, tmdbId, season, episode };
  const externalSubtitlesPromise = getExternalSubtitles(
    mediaType,
    tmdbId,
    season,
    episode
  ).catch(() => [] as SubtitleTrack[]);

  const streamPromise = (async () => {
    if (options?.audio) {
      const audioRequest = parseAudioRequest(options.audio);
      if (!audioRequest) throw new Error("Unsupported audio option");
      return resolveForAudioRequest(ctx, audioRequest);
    }
    return resolveAcrossProviders(ctx, exclude);
  })();

  const promise = Promise.all([streamPromise, externalSubtitlesPromise])
    .then(([stream, externalSubtitles]) => {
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
        subtitles: mergeSubtitles(stream.subtitles, externalSubtitles),
        audioTracks: stream.audioTracks,
        activeAudioId: stream.activeAudioId,
        preferredAudioLanguage: stream.preferredAudioLanguage,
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
  options?: { refresh?: boolean; exclude?: string[]; audio?: string }
): Promise<ResolvedStream> {
  return resolveWithCache("movie", tmdbId, undefined, undefined, options);
}

export function resolveTvStream(
  tmdbId: string,
  season: string,
  episode: string,
  options?: { refresh?: boolean; exclude?: string[]; audio?: string }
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
