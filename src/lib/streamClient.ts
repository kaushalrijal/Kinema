export interface StreamAudioTrack {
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

export interface StreamSubtitleTrack {
  label: string;
  language: string;
  isDefault: boolean;
  url?: string;
}

export interface StreamResponse {
  provider: string;
  providerId?: string;
  streamUrl: string;
  streamType: string;
  masterPlaylist?: string;
  subtitles?: StreamSubtitleTrack[];
  audioTracks?: StreamAudioTrack[];
  activeAudioId?: string;
  preferredAudioLanguage?: string;
  maxHeight?: number;
  expiresAt?: number;
  error?: string;
}

export interface SourceOption {
  id: string;
  label: string;
  available: boolean;
  maxHeight?: number;
  streamType?: string;
}

export interface SourceDiscoveryResult {
  options: SourceOption[];
  complete: boolean;
}

export class StreamRequestError extends Error {
  readonly code: string;
  readonly providers: string[];

  constructor(
    message: string,
    options?: { code?: string; providers?: string[] }
  ) {
    super(message);
    this.name = "StreamRequestError";
    this.code = options?.code || "error";
    this.providers = options?.providers || [];
  }
}

const NETWORK_ERROR_MESSAGE =
  "We couldn't reach the stream service. Check your connection and try again.";
const GENERIC_ERROR_MESSAGE =
  "Something went wrong while finding a stream. Please try again.";
const UNAVAILABLE_ERROR_MESSAGE =
  "We checked every source and couldn't find a playable stream for this title.";

interface ErrorPayload {
  code?: string;
  error?: string;
  providers?: string[];
}

function parseJsonSafely<T>(response: Response): Promise<T | null> {
  return response
    .json()
    .then((data) => data as T)
    .catch(() => null);
}

function toStreamRequestError(payload: ErrorPayload | null): StreamRequestError {
  if (payload?.code === "unavailable") {
    return new StreamRequestError(payload.error || UNAVAILABLE_ERROR_MESSAGE, {
      code: "unavailable",
      providers: Array.isArray(payload.providers) ? payload.providers : [],
    });
  }
  return new StreamRequestError(payload?.error || GENERIC_ERROR_MESSAGE, {
    code: "error",
  });
}

interface CacheEntry {
  promise: Promise<StreamResponse>;
  timestamp: number;
}

interface AudioOptionsCacheEntry {
  promise: Promise<AudioOptionsResult>;
  timestamp: number;
}

export interface AudioOptionsResult {
  options: AudioOption[];
  complete: boolean;
}

const STREAM_CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const SOURCE_OPTIONS_CLIENT_TTL_MS = 2 * 60 * 1000;
// Server-side provider resolution is bounded; keep a slightly larger client
// timeout so a stalled request surfaces an error instead of hanging forever.
const CLIENT_REQUEST_TIMEOUT_MS = 60000;
const streamClientCache = new Map<string, CacheEntry>();
const audioOptionsCache = new Map<string, AudioOptionsCacheEntry>();
const sourceOptionsCache = new Map<
  string,
  { promise: Promise<SourceDiscoveryResult>; timestamp: number }
>();
const prefetchedMedia = new Set<string>();

function parseAttribute(line: string, name: string) {
  const match = line.match(new RegExp(`${name}=(?:"([^"]*)"|([^,]*))`));
  return match?.[1] ?? match?.[2] ?? "";
}

function resolveUri(uri: string, base: string) {
  try {
    return new URL(uri, base).toString();
  } catch {
    return uri;
  }
}

function fetchWithTimeout(url: string, timeoutMs = 25000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() =>
    clearTimeout(timeout)
  );
}

async function prefetchFirstMedia(data: StreamResponse) {
  const master = data.masterPlaylist;
  if (!master) return;

  const base = data.streamUrl;
  const lines = master.split("\n");
  const audioLines = lines.filter((line) =>
    line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO")
  );
  const preferredAudioLine =
    audioLines.find((line) => /DEFAULT=YES/.test(line)) ??
    audioLines.find((line) =>
      /^(en|eng)$/i.test(parseAttribute(line, "LANGUAGE"))
    ) ??
    audioLines[0];
  const audioUri = preferredAudioLine
    ? resolveUri(parseAttribute(preferredAudioLine, "URI"), base)
    : null;

  let videoUri: string | null = null;
  let highestHeight = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].startsWith("#EXT-X-STREAM-INF:")) continue;
    const nextLine = lines[i + 1];
    if (!nextLine || nextLine.startsWith("#")) continue;
    const resolution = lines[i].match(/RESOLUTION=\d+x(\d+)/);
    const height = resolution ? Number(resolution[1]) : 0;
    if (height > highestHeight) {
      highestHeight = height;
      videoUri = resolveUri(nextLine, base);
    }
  }

  const isMediaPlaylist =
    !videoUri &&
    master.includes("#EXTINF") &&
    !master.includes("#EXT-X-STREAM-INF");

  const fetchText = (url: string) =>
    fetchWithTimeout(url)
      .then((response) => (response.ok ? response.text() : ""))
      .catch(() => "");

  const [videoPlaylist, audioPlaylist] = await Promise.all([
    videoUri
      ? fetchText(videoUri)
      : Promise.resolve(isMediaPlaylist ? master : ""),
    audioUri ? fetchText(audioUri) : Promise.resolve(""),
  ]);

  const tasks: Promise<unknown>[] = [];
  const keyUrls = new Set<string>();
  for (const playlist of [videoPlaylist, audioPlaylist]) {
    if (!playlist) continue;

    const keyMatches = Array.from(
      playlist.matchAll(/#EXT-X-KEY:[^\n]*URI="([^"]+)"/g)
    );
    for (const match of keyMatches) {
      const keyUrl = resolveUri(match[1], base);
      if (keyUrls.has(keyUrl)) continue;
      keyUrls.add(keyUrl);
      tasks.push(
        fetchWithTimeout(keyUrl)
          .then((response) => response.arrayBuffer())
          .catch(() => undefined)
      );
    }

    const firstSegment = playlist
      .split("\n")
      .find((line) => line.trim() && !line.startsWith("#"));
    if (firstSegment) {
      tasks.push(
        fetchWithTimeout(resolveUri(firstSegment.trim(), base))
          .then((response) => response.arrayBuffer())
          .catch(() => undefined)
      );
    }
  }

  await Promise.all(tasks);
}

export function fetchStream(
  endpoint: string,
  options?: {
    refresh?: boolean;
    exclude?: string[];
    audio?: string;
    source?: string;
  }
): Promise<StreamResponse> {
  const now = Date.now();
  const exclude = options?.exclude ?? [];
  const audio = options?.audio || "";
  const source = options?.source?.trim().toLowerCase() || "";
  const cacheKey = `${endpoint}|audio:${audio}|source:${source}`;
  const bypassCache = Boolean(options?.refresh) || exclude.length > 0;
  const cached = streamClientCache.get(cacheKey);

  if (
    !bypassCache &&
    cached &&
    now - cached.timestamp < STREAM_CLIENT_CACHE_TTL_MS
  ) {
    return cached.promise;
  }

  const params = new URLSearchParams();
  if (options?.refresh) params.set("refresh", "1");
  if (exclude.length > 0) params.set("exclude", exclude.join(","));
  if (audio) params.set("audio", audio);
  if (source) params.set("source", source);
  const query = params.toString();
  const url = `${endpoint}${query ? `${endpoint.includes("?") ? "&" : "?"}${query}` : ""}`;

  const promise = fetchWithTimeout(url, CLIENT_REQUEST_TIMEOUT_MS)
    .then(async (response) => {
      const data = (await parseJsonSafely<
        StreamResponse & ErrorPayload
      >(response)) as (StreamResponse & ErrorPayload) | null;
      if (!data) {
        throw new StreamRequestError(NETWORK_ERROR_MESSAGE, {
          code: "network",
        });
      }
      if (!response.ok || !data.streamUrl) {
        throw toStreamRequestError(data);
      }
      return data as StreamResponse;
    })
    .catch((error) => {
      if (streamClientCache.get(cacheKey)?.promise === promise) {
        streamClientCache.delete(cacheKey);
      }
      if (error instanceof StreamRequestError) throw error;
      throw new StreamRequestError(NETWORK_ERROR_MESSAGE, {
        code: "network",
      });
    });

  streamClientCache.set(cacheKey, { promise, timestamp: now });
  return promise;
}

export function fetchSourceOptions(
  sourceEndpoint: string,
  options?: { refresh?: boolean }
): Promise<SourceDiscoveryResult> {
  const base = sourceEndpoint.replace(
    "/api/stream/",
    "/api/stream/sources/"
  );
  const params = new URLSearchParams();
  if (options?.refresh) params.set("refresh", "1");
  const query = params.toString();
  const url = `${base}${query ? `${base.includes("?") ? "&" : "?"}${query}` : ""}`;
  const now = Date.now();
  const cached = sourceOptionsCache.get(url);
  if (
    !options?.refresh &&
    cached &&
    now - cached.timestamp < SOURCE_OPTIONS_CLIENT_TTL_MS
  ) {
    return cached.promise;
  }
  if (options?.refresh) sourceOptionsCache.delete(url);

  const promise = fetchWithTimeout(url, 20000)
    .then(async (response) => {
      const data = await parseJsonSafely<
        SourceDiscoveryResult & ErrorPayload
      >(response);
      if (!data) {
        throw new StreamRequestError(NETWORK_ERROR_MESSAGE, {
          code: "network",
        });
      }
      if (!response.ok || !Array.isArray(data.options)) {
        throw toStreamRequestError(data);
      }
      const result: SourceDiscoveryResult = {
        options: data.options,
        complete: data.complete !== false,
      };
      // A partial discovery (a provider timed out) is not cached on the
      // client so the next visit picks up its freshly warmed server result.
      if (!result.complete && sourceOptionsCache.get(url)?.promise === promise) {
        sourceOptionsCache.delete(url);
      }
      return result;
    })
    .catch((error) => {
      if (sourceOptionsCache.get(url)?.promise === promise) {
        sourceOptionsCache.delete(url);
      }
      if (error instanceof StreamRequestError) throw error;
      throw new StreamRequestError(NETWORK_ERROR_MESSAGE, {
        code: "network",
      });
    });

  sourceOptionsCache.set(url, { promise, timestamp: now });
  return promise;
}

export function prefetchStream(endpoint: string) {
  fetchStream(endpoint)
    .then((data) => {
      if (prefetchedMedia.has(endpoint)) return;
      prefetchedMedia.add(endpoint);
      prefetchFirstMedia(data).catch(() => undefined);
    })
    .catch(() => {
      // Prefetch failures are non-fatal; the player will retry on click.
    });
}

export function fetchAudioOptions(
  sourceEndpoint: string,
  options?: {
    refresh?: boolean;
    only?: string;
    exclude?: string[];
  }
): Promise<AudioOptionsResult> {
  const endpoint = sourceEndpoint.replace(
    "/api/stream/",
    "/api/stream/audio/"
  );
  const params = new URLSearchParams();
  if (options?.only) params.set("only", options.only);
  if (options?.exclude?.length) {
    params.set("exclude", options.exclude.join(","));
  }
  if (options?.refresh) params.set("refresh", "1");
  const query = params.toString();
  const url = `${endpoint}${query ? `${endpoint.includes("?") ? "&" : "?"}${query}` : ""}`;
  const now = Date.now();
  const cached = audioOptionsCache.get(url);
  if (
    !options?.refresh &&
    cached &&
    now - cached.timestamp < STREAM_CLIENT_CACHE_TTL_MS
  ) {
    return cached.promise;
  }
  if (options?.refresh) audioOptionsCache.delete(url);

  const promise = fetchWithTimeout(url, CLIENT_REQUEST_TIMEOUT_MS)
    .then(async (response) => {
      const data = (await response.json()) as {
        options?: AudioOption[];
        complete?: boolean;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Unable to load audio options");
      }
      const options = Array.isArray(data.options) ? data.options : [];
      const complete = data.complete !== false && options.length > 0;
      // Never hold on to an empty or partial answer: a provider that timed
      // out should be retried the next time the menu opens.
      if (
        (!complete || options.length === 0) &&
        audioOptionsCache.get(url)?.promise === promise
      ) {
        audioOptionsCache.delete(url);
      }
      return { options, complete };
    })
    .catch((error) => {
      if (audioOptionsCache.get(url)?.promise === promise) {
        audioOptionsCache.delete(url);
      }
      throw error;
    });

  audioOptionsCache.set(url, { promise, timestamp: now });
  return promise;
}
