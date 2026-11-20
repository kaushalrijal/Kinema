import { NextResponse } from "next/server";
import { resolveMovieStream } from "@/lib/streamResolver";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const stream = await resolveMovieStream(params.id);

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
            : "Unable to resolve a movie stream",
      },
      { status: 502 }
    );
  }
}
