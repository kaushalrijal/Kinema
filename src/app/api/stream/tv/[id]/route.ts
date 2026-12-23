import { NextRequest, NextResponse } from "next/server";
import { materializeStream, resolveTvStream } from "@/lib/streamResolver";
import { streamErrorResponse } from "@/lib/streamApi";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const season = request.nextUrl.searchParams.get("season") || "1";
  const episode = request.nextUrl.searchParams.get("episode") || "1";
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const audio = request.nextUrl.searchParams.get("audio") || undefined;
  const source = request.nextUrl.searchParams.get("source") || undefined;
  const exclude = (request.nextUrl.searchParams.get("exclude") || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  try {
    const stream = await resolveTvStream(params.id, season, episode, {
      refresh,
      exclude,
      audio,
      source,
    });
    const payload = materializeStream(stream, request.nextUrl.origin);

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    return streamErrorResponse(error, `tv/${params.id}`);
  }
}
