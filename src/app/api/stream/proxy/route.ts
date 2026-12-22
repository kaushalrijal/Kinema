import { NextRequest, NextResponse } from "next/server";
import {
  PROXY_HEADERS,
  ProxyProvider,
  rewritePlaylistThroughProxy,
  verifyProxySignature,
} from "@/lib/streamProxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Content-Type",
  "Access-Control-Expose-Headers":
    "Content-Length, Content-Range, Accept-Ranges, Content-Type",
};

function corsResponse(body: BodyInit | null, status: number, headers: Record<string, string> = {}) {
  return new NextResponse(body, {
    status,
    headers: { ...CORS_HEADERS, ...headers },
  });
}

export async function OPTIONS() {
  return corsResponse(null, 204);
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const provider = params.get("p") || "";
  const targetUrl = params.get("url") || "";
  const signature = params.get("sig") || "";

  if (!verifyProxySignature(provider, targetUrl, signature)) {
    return corsResponse("Forbidden", 403);
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return corsResponse("Invalid URL", 400);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return corsResponse("Invalid protocol", 400);
  }

  const upstreamHeaders: Record<string, string> = {
    ...PROXY_HEADERS[provider as ProxyProvider],
  };
  const range = request.headers.get("range");
  if (range) upstreamHeaders.Range = range;

  let upstream: Response;
  try {
    upstream = await fetch(parsed.toString(), {
      headers: upstreamHeaders,
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return corsResponse("Upstream unavailable", 502);
  }

  if (!upstream.ok && upstream.status !== 206) {
    return corsResponse("Upstream error", upstream.status);
  }

  const contentType = upstream.headers.get("content-type") || "";
  const finalUrl = upstream.url || parsed.toString();
  const targetPath = parsed.pathname.toLowerCase();
  const looksLikePlaylist =
    /mpegurl/i.test(contentType) ||
    /\.(m3u8|txt)$/.test(targetPath) ||
    /\.(m3u8|txt)$/.test(new URL(finalUrl).pathname.toLowerCase());

  if (looksLikePlaylist) {
    const text = await upstream.text();
    if (text.trimStart().startsWith("#EXTM3U")) {
      const rewritten = rewritePlaylistThroughProxy(
        text,
        finalUrl,
        provider as ProxyProvider,
        false
      );
      return corsResponse(rewritten, 200, {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
      });
    }
    return corsResponse(text, 200, {
      "Content-Type": contentType || "text/plain",
      "Cache-Control": "no-store",
    });
  }

  const headers: Record<string, string> = {
    ...CORS_HEADERS,
    "Cache-Control": "public, max-age=3600",
  };
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
    "last-modified",
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}
