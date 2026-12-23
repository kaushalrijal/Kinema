import { NextRequest, NextResponse } from "next/server";
import { discoverAudioOptions } from "@/lib/streamResolver";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { type: string; id: string } }
) {
  const mediaType = params.type === "tv" ? "tv" : params.type === "movie" ? "movie" : null;
  if (!mediaType) {
    return NextResponse.json({ error: "Invalid media type" }, { status: 400 });
  }
  const season = request.nextUrl.searchParams.get("season") || "1";
  const episode = request.nextUrl.searchParams.get("episode") || "1";
  const only = request.nextUrl.searchParams.get("only") || undefined;
  const exclude = (request.nextUrl.searchParams.get("exclude") || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";

  try {
    const result = await discoverAudioOptions(
      mediaType,
      params.id,
      mediaType === "tv" ? season : undefined,
      mediaType === "tv" ? episode : undefined,
      { only, exclude, refresh }
    );
    return NextResponse.json(
      { options: result.options, complete: result.complete },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to discover audio tracks",
      },
      { status: 502 }
    );
  }
}
