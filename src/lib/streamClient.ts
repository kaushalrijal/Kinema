export interface StreamAudioTrack {
  label: string;
  language: string;
  isDefault: boolean;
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
  expiresAt?: number;
  error?: string;
}

interface CacheEntry {
  promise: Promise<StreamResponse>;
  timestamp: number;
}

const STREAM_CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const streamClientCache = new Map<string, CacheEntry>();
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
  let lowestHeight = Number.POSITIVE_INFINITY;
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].startsWith("#EXT-X-STREAM-INF:")) continue;
    const nextLine = lines[i + 1];
    if (!nextLine || nextLine.startsWith("#")) continue;
    const resolution = lines[i].match(/RESOLUTION=\d+x(\d+)/);
    const height = resolution ? Number(resolution[1]) : Number.POSITIVE_INFINITY;
    if (height < lowestHeight) {
      lowestHeight = height;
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
  options?: { refresh?: boolean; exclude?: string[] }
): Promise<StreamResponse> {
  const now = Date.now();
  const exclude = options?.exclude ?? [];
  const bypassCache = Boolean(options?.refresh) || exclude.length > 0;
  const cached = streamClientCache.get(endpoint);

  if (!bypassCache && cached && now - cached.timestamp < STREAM_CLIENT_CACHE_TTL_MS) {
    return cached.promise;
  }

  const params = new URLSearchParams();
  if (options?.refresh) params.set("refresh", "1");
  if (exclude.length > 0) params.set("exclude", exclude.join(","));
  const query = params.toString();
  const url = `${endpoint}${query ? `${endpoint.includes("?") ? "&" : "?"}${query}` : ""}`;

  const promise = fetch(url, { cache: "no-store" })
    .then(async (response) => {
      const data = (await response.json()) as StreamResponse;
      if (!response.ok || !data.streamUrl) {
        throw new Error(data.error || "No playable stream was found.");
      }
      return data;
    })
    .catch((error) => {
      if (streamClientCache.get(endpoint)?.promise === promise) {
        streamClientCache.delete(endpoint);
      }
      throw error;
    });

  streamClientCache.set(endpoint, { promise, timestamp: now });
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
