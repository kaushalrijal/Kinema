import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import {
  getTmdbMeta,
  materializeStream,
  normalizeLanguage,
  resolveMovieStream,
  resolveTvStream,
} from "@/lib/streamResolver";
import { streamErrorResponse } from "@/lib/streamApi";
import { BROWSER_USER_AGENT } from "@/lib/streamProxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const FFMPEG_PATH = process.env.FFMPEG_PATH || "ffmpeg";

function parseAttribute(line: string, name: string) {
  const match = line.match(new RegExp(`${name}=(?:"([^"]*)"|([^,]*))`));
  return match?.[1] ?? match?.[2] ?? "";
}

function forceYes(line: string, attribute: string) {
  if (new RegExp(`${attribute}=`).test(line)) {
    return line.replace(new RegExp(`${attribute}=(YES|NO)`), `${attribute}=YES`);
  }
  return line.replace(/URI="/, `${attribute}=YES,URI="`);
}

interface Variant {
  inf: string;
  uri: string;
  height: number;
  bandwidth: number;
}

function buildVariantPlaylist(
  master: string,
  quality: number | undefined,
  preferredAudioLanguage: string | undefined
): { playlist: string; height: number } {
  const lines = master
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const variants: Variant[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].startsWith("#EXT-X-STREAM-INF:")) continue;
    const next = lines[i + 1];
    if (!next || next.startsWith("#")) continue;
    const height = Number(lines[i].match(/RESOLUTION=\d+x(\d+)/)?.[1] || 0);
    const bandwidth = Number(
      lines[i].match(/BANDWIDTH=(\d+)/)?.[1] || 0
    );
    variants.push({ inf: lines[i], uri: next, height, bandwidth });
  }
  if (variants.length === 0) {
    return { playlist: master, height: 0 };
  }

  let selected: Variant;
  if (quality && quality > 0) {
    const exact = variants.find((variant) => variant.height === quality);
    if (exact) {
      selected = exact;
    } else {
      const lower = variants
        .filter((variant) => variant.height > 0 && variant.height <= quality)
        .sort(
          (a, b) => b.height - a.height || b.bandwidth - a.bandwidth
        )[0];
      const higher = variants
        .filter((variant) => variant.height > quality)
        .sort((a, b) => a.height - b.height || a.bandwidth - b.bandwidth)[0];
      selected =
        lower ||
        higher ||
        [...variants].sort((a, b) => b.bandwidth - a.bandwidth)[0];
    }
  } else {
    selected = [...variants].sort(
      (a, b) => b.height - a.height || b.bandwidth - a.bandwidth
    )[0];
  }

  const audioLines = lines.filter((line) =>
    line.startsWith("#EXT-X-MEDIA:TYPE=AUDIO")
  );
  let selectedAudio: string | null = null;
  if (audioLines.length > 0) {
    if (preferredAudioLanguage) {
      const wanted = normalizeLanguage(preferredAudioLanguage).code;
      selectedAudio =
        audioLines.find((line) => {
          const language = parseAttribute(line, "LANGUAGE");
          const name = parseAttribute(line, "NAME");
          return (
            normalizeLanguage(language).code === wanted ||
            normalizeLanguage(name).code === wanted
          );
        }) ?? null;
    }
    if (!selectedAudio) {
      selectedAudio =
        audioLines.find((line) => /DEFAULT=YES/.test(line)) ??
        audioLines.find((line) => /LANGUAGE="(en|eng)"/i.test(line)) ??
        audioLines[0];
    }
    selectedAudio = forceYes(forceYes(selectedAudio, "DEFAULT"), "AUTOSELECT");
  }

  const playlist = [
    "#EXTM3U",
    "#EXT-X-VERSION:3",
    ...(selectedAudio ? [selectedAudio] : []),
    selected.inf,
    selected.uri,
  ].join("\n");

  return { playlist, height: selected.height };
}

function sanitizeFilename(name: string) {
  return (
    name
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "kinema-download.mp4"
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: { type: string; id: string } }
) {
  const mediaType =
    params.type === "tv" ? "tv" : params.type === "movie" ? "movie" : null;
  if (!mediaType) {
    return NextResponse.json({ error: "Invalid media type" }, { status: 400 });
  }

  const searchParams = request.nextUrl.searchParams;
  const season = searchParams.get("season") || "1";
  const episode = searchParams.get("episode") || "1";
  const audio = searchParams.get("audio") || undefined;
  const source = searchParams.get("source") || undefined;
  const qualityRaw = Number(searchParams.get("quality") || 0);
  const quality =
    Number.isFinite(qualityRaw) && qualityRaw > 0 ? qualityRaw : undefined;

  let stream;
  try {
    stream =
      mediaType === "tv"
        ? await resolveTvStream(params.id, season, episode, { audio, source })
        : await resolveMovieStream(params.id, { audio, source });
  } catch (error) {
    return streamErrorResponse(error, `download/${mediaType}/${params.id}`);
  }

  const materialized = materializeStream(stream, request.nextUrl.origin);
  const meta = await getTmdbMeta(mediaType, params.id).catch(() => null);

  const isHls =
    materialized.streamType === "hls" ||
    Boolean(materialized.masterPlaylist) ||
    /\.m3u8(\?|$)/i.test(materialized.streamUrl);

  let input = materialized.streamUrl;
  let tempDir: string | null = null;
  let chosenHeight = quality || 0;

  if (materialized.masterPlaylist) {
    const built = buildVariantPlaylist(
      materialized.masterPlaylist,
      quality,
      materialized.preferredAudioLanguage
    );
    chosenHeight = built.height || chosenHeight;
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "kinema-dl-"));
    input = path.join(tempDir, "playlist.m3u8");
    fs.writeFileSync(input, built.playlist, "utf8");
  }

  const cleanup = () => {
    if (!tempDir) return;
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    tempDir = null;
  };

  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-protocol_whitelist",
    "file,http,https,tcp,tls,crypto,data",
    // Proxied HLS segments have no matching file extension, which ffmpeg's
    // strict extension checks reject (Castle serves TS as .jpg, MeowTV via
    // /api/stream/proxy). Relax those checks for the input.
    "-extension_picky",
    "0",
    "-allowed_extensions",
    "ALL",
    "-allowed_segment_extensions",
    "ALL",
  ];
  if (/^https?:\/\//i.test(input)) {
    args.push("-user_agent", BROWSER_USER_AGENT);
  }
  args.push("-i", input);
  args.push("-map", "0:v:0?", "-map", "0:a:0?", "-c", "copy");
  if (isHls) args.push("-bsf:a", "aac_adtstoasc");
  args.push(
    "-movflags",
    "frag_keyframe+empty_moov+default_base_moof",
    "-f",
    "mp4",
    "pipe:1"
  );

  const child = spawn(FFMPEG_PATH, args, { stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  const queued: Buffer[] = [];
  let firstChunk: Buffer | null = null;
  let firstSettled = false;
  let resolveFirst: (() => void) | null = null;
  let rejectFirst: ((error: Error) => void) | null = null;
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  let exited = false;
  let aborted = false;

  const firstPromise = new Promise<void>((resolve, reject) => {
    resolveFirst = resolve;
    rejectFirst = reject;
  });

  const killChild = () => {
    if (exited) return;
    aborted = true;
    try {
      child.kill("SIGKILL");
    } catch {
      // ignore
    }
    cleanup();
  };

  request.signal.addEventListener("abort", killChild);

  child.stderr.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-4000);
  });

  child.stdout.on("data", (chunk: Buffer) => {
    if (!firstSettled) {
      firstChunk = chunk;
      firstSettled = true;
      resolveFirst?.();
      return;
    }
    if (controller) {
      try {
        controller.enqueue(new Uint8Array(chunk));
      } catch {
        // stream was cancelled
      }
    } else {
      queued.push(chunk);
    }
  });

  child.on("error", (error) => {
    exited = true;
    if (!firstSettled) {
      firstSettled = true;
      rejectFirst?.(error);
    } else if (controller) {
      try {
        controller.error(error);
      } catch {
        // ignore
      }
    }
    cleanup();
  });

  child.on("close", (code, signal) => {
    exited = true;
    if (!firstSettled) {
      firstSettled = true;
      const detail =
        stderr
          .trim()
          .split("\n")
          .filter(Boolean)
          .slice(-1)[0] || `ffmpeg exited with code ${code ?? signal ?? "?"}`;
      rejectFirst?.(new Error(detail));
      cleanup();
      return;
    }
    if (controller) {
      try {
        controller.close();
      } catch {
        // ignore
      }
    }
    cleanup();
  });

  try {
    await firstPromise;
  } catch (error) {
    request.signal.removeEventListener("abort", killChild);
    console.warn(
      `[stream-api] download/${mediaType}/${params.id} could not start:`,
      error
    );
    return NextResponse.json(
      {
        code: "error",
        error:
          "This download couldn't be started. Try another source or quality.",
      },
      { status: 502 }
    );
  }

  const baseTitle =
    meta?.title ||
    (mediaType === "tv" ? `Series ${params.id}` : `Movie ${params.id}`);
  const yearPart = meta?.year ? ` (${meta.year})` : "";
  const episodePart =
    mediaType === "tv"
      ? ` - S${season.padStart(2, "0")}E${episode.padStart(2, "0")}`
      : "";
  const qualityPart = chosenHeight ? ` - ${chosenHeight}p` : "";
  const filename = sanitizeFilename(
    `Kinema - ${baseTitle}${yearPart}${episodePart}${qualityPart}.mp4`
  );
  const asciiFilename = filename.replace(/[^\x20-\x7e]/g, "_");

  const body = new ReadableStream<Uint8Array>({
    start(streamController) {
      controller = streamController;
      if (firstChunk) streamController.enqueue(new Uint8Array(firstChunk));
      for (const chunk of queued.splice(0)) {
        streamController.enqueue(new Uint8Array(chunk));
      }
      if (exited) {
        try {
          streamController.close();
        } catch {
          // ignore
        }
        cleanup();
      }
    },
    cancel() {
      killChild();
    },
  });

  if (aborted) {
    return new NextResponse(null, { status: 499 });
  }

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "video/mp4",
      "Content-Disposition": `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(
        filename
      )}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
