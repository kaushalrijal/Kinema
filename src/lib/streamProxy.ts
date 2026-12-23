import crypto from "crypto";

/**
 * Some direct-stream providers require an Origin/Referer (or a non-browser
 * User-Agent) on every playlist and segment request. Browsers refuse to let
 * script set those headers, so those streams are fetched through our own
 * signed proxy route instead.
 *
 * Proxy URLs are HMAC-signed so the route can never be abused as an open
 * proxy: only URLs minted by the resolver are accepted.
 */

export const PROXY_ORIGIN_PLACEHOLDER = "{{ORIGIN}}";

export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36";

export type ProxyProvider =
  | "watchout"
  | "yastream"
  | "meowtv"
  | "castle"
  | "subtitle";

export const PROXY_PROVIDERS: ProxyProvider[] = [
  "watchout",
  "yastream",
  "meowtv",
  "castle",
  "subtitle",
];

export const PROXY_HEADERS: Record<ProxyProvider, Record<string, string>> = {
  watchout: {
    "User-Agent": BROWSER_USER_AGENT,
    Origin: "https://vidout.pages.dev",
    Referer: "https://vidout.pages.dev/",
    Accept: "*/*",
  },
  yastream: {
    "User-Agent":
      "Dalvik/2.1.0 (Linux; U; Android 14; SM-S68B Build/UP1A.231005.007)",
    Accept: "*/*",
  },
  meowtv: {
    "User-Agent": BROWSER_USER_AGENT,
    Origin: "https://meowtv.ru",
    Referer: "https://meowtv.ru/",
    Accept: "*/*",
  },
  castle: {
    "User-Agent": BROWSER_USER_AGENT,
    Origin: "https://api.hlowb.com",
    Referer: "https://api.hlowb.com/",
    Accept: "*/*",
  },
  subtitle: {
    "User-Agent": BROWSER_USER_AGENT,
    Accept: "text/vtt, text/plain, */*",
  },
};

const PROXY_SECRET =
  process.env.STREAM_PROXY_SECRET || "kinema-stream-proxy-v1";

function signature(
  provider: ProxyProvider,
  targetUrl: string,
  referer = ""
) {
  return crypto
    .createHmac("sha256", PROXY_SECRET)
    .update(`${provider}\n${targetUrl}\n${referer}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyProxySignature(
  provider: string,
  targetUrl: string,
  sig: string,
  referer = ""
) {
  if (!PROXY_PROVIDERS.includes(provider as ProxyProvider)) return false;
  if (!targetUrl || !sig) return false;
  const expected = signature(provider as ProxyProvider, targetUrl, referer);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signProxyPath(
  provider: ProxyProvider,
  targetUrl: string,
  referer = ""
): string {
  const sig = signature(provider, targetUrl, referer);
  const ref = referer ? `&ref=${encodeURIComponent(referer)}` : "";
  return `/api/stream/proxy?p=${provider}&url=${encodeURIComponent(
    targetUrl
  )}${ref}&sig=${sig}`;
}

/** Absolute (placeholder-origin) proxy URL — safe to put inside a Blob playlist. */
export function signProxyUrl(
  provider: ProxyProvider,
  targetUrl: string,
  referer = ""
) {
  return `${PROXY_ORIGIN_PLACEHOLDER}${signProxyPath(
    provider,
    targetUrl,
    referer
  )}`;
}

export function resolveAbsoluteUrl(uri: string, baseUrl: string) {
  try {
    return new URL(uri, baseUrl).toString();
  } catch {
    return uri;
  }
}

/**
 * Rewrites every URI in an HLS playlist (URI="..." attributes and segment /
 * variant lines) so it points back through our signed proxy.
 */
export function rewritePlaylistThroughProxy(
  playlist: string,
  baseUrl: string,
  provider: ProxyProvider,
  absolute = false,
  referer = ""
): string {
  const proxify = (uri: string) => {
    const absoluteUri = resolveAbsoluteUrl(uri, baseUrl);
    return absolute
      ? signProxyUrl(provider, absoluteUri, referer)
      : signProxyPath(provider, absoluteUri, referer);
  };

  return playlist
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;

      if (trimmed.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
          return `URI="${proxify(uri)}"`;
        });
      }

      return proxify(trimmed);
    })
    .join("\n");
}

export function materializeOrigin(value: string, origin: string) {
  return value.replaceAll(PROXY_ORIGIN_PLACEHOLDER, origin);
}
