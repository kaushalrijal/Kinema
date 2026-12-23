import { NextRequest, NextResponse } from "next/server";
import { discoverSourceOptions } from "@/lib/streamResolver";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { type: string; id: string } }
) {
  const mediaType =
    params.type === "tv" ? "tv" : params.type === "movie" ? "movie" : null;
  if (!mediaType) {
    return NextResponse.json(
      { code: "error", error: "Invalid media type" },
      { status: 400 }
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const season = searchParams.get("season") || "1";
  const episode = searchParams.get("episode") || "1";
  const refresh = searchParams.get("refresh") === "1";

  try {
    const result = await discoverSourceOptions(
      mediaType,
      params.id,
      mediaType === "tv" ? season : undefined,
      mediaType === "tv" ? episode : undefined,
      { refresh }
    );
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error(
      `[stream-api] sources/${mediaType}/${params.id} failed:`,
      error
    );
    return NextResponse.json(
      { code: "error", error: "Could not check the available sources." },
      { status: 502 }
    );
  }
}
