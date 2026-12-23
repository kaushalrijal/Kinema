import { NextResponse } from "next/server";
import { StreamUnavailableError } from "./streamResolver";

const UNAVAILABLE_MESSAGE =
  "We checked every source and couldn't find a playable stream for this title.";
const GENERIC_ERROR_MESSAGE =
  "Something went wrong while finding a stream. Please try again.";

/**
 * Turns resolver failures into stable, user-facing JSON. Technical provider
 * details stay in the server logs; clients only receive a friendly message,
 * a machine-readable code, and the public labels of the sources checked.
 */
export function streamErrorResponse(error: unknown, context: string) {
  if (error instanceof StreamUnavailableError) {
    console.warn(
      `[stream-api] ${context} unavailable (${error.checkedProviders.join(
        ", "
      )})${error.technicalDetails ? `: ${error.technicalDetails}` : ""}`
    );
    return NextResponse.json(
      {
        code: "unavailable",
        error: UNAVAILABLE_MESSAGE,
        providers: error.checkedProviders,
      },
      { status: 502 }
    );
  }

  console.error(`[stream-api] ${context} failed:`, error);
  return NextResponse.json(
    { code: "error", error: GENERIC_ERROR_MESSAGE },
    { status: 502 }
  );
}
