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

function srtToVtt(input: string) {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (/^WEBVTT/.test(text.trimStart())) return text;

  const cues: string[] = [];
  const blocks = text.split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trimEnd());
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex === -1) continue;
    const timing = lines[timingIndex]
      .trim()
      .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
      .replace(/(\d{2}:\d{2}),(\d{3})/g, "00:$1.$2")
      .replace(/\s+X1:.*$/i, "");
    const body = lines
      .slice(timingIndex + 1)
      .map((line) =>
        line
          .replace(/<font[^>]*>/gi, "")
          .replace(/<\/font>/gi, "")
          .replace(/\{\\[^}]+\}/g, "")
      )
      .join("\n")
      .trim();
    if (!timing || !body) continue;
    cues.push(`${timing}\n${body}`);
  }

  return `WEBVTT\n\n${cues.join("\n\n")}${cues.length ? "\n" : ""}`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const provider = params.get("p") || "";
  const targetUrl = params.get("url") || "";
  const signature = params.get("sig") || "";
  const referer = params.get("ref") || "";

  if (!verifyProxySignature(provider, targetUrl, signature, referer)) {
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
  if ((provider === "meowtv" || provider === "castle") && referer) {
    upstreamHeaders.Referer = referer;
    delete upstreamHeaders.Origin;
  }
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

  if (
    provider === "subtitle" ||
    /subrip|x-subrip/i.test(contentType) ||
    /\.srt$/i.test(targetPath)
  ) {
    const text = await upstream.text();
    return corsResponse(srtToVtt(text), 200, {
      "Content-Type": "text/vtt; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    });
  }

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
        false,
        referer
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
