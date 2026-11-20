import { NextRequest, NextResponse } from "next/server";
import { resolveTvStream } from "@/lib/streamResolver";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const season = request.nextUrl.searchParams.get("season") || "1";
  const episode = request.nextUrl.searchParams.get("episode") || "1";

  try {
    const stream = await resolveTvStream(params.id, season, episode);

    return NextResponse.json(stream, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to resolve an episode stream",
      },
      { status: 502 }
    );
  }
}
