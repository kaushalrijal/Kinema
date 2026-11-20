"use client";

import Hls from "hls.js";
import React, { useEffect, useRef, useState } from "react";

interface KinemaVideoPlayerProps {
  posterUrl?: string;
  sourceEndpoint: string;
  title: string;
}

interface StreamResponse {
  provider: string;
  streamUrl: string;
  streamType: string;
  subtitles?: Array<{
    url?: string;
    language?: string;
    label?: string;
  }>;
  error?: string;
}

export default function KinemaVideoPlayer({
  posterUrl,
  sourceEndpoint,
  title,
}: KinemaVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [startsMuted] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("muted") === "1";
  });

  useEffect(() => {
    let cancelled = false;
    let hls: Hls | null = null;
    let didAutoPlay = false;

    async function loadStream() {
      const video = videoRef.current;
      if (!video) return;

      setError(null);
      setLoading(true);
      setProvider(null);

      try {
        if (startsMuted) {
          video.muted = true;
          video.volume = 0;
        }

        const response = await fetch(sourceEndpoint, { cache: "no-store" });
        const data = (await response.json()) as StreamResponse;

        if (!response.ok || !data.streamUrl) {
          throw new Error(data.error || "No playable stream was found.");
        }

        if (cancelled) return;

        setProvider(data.provider);
        video.pause();
        video.removeAttribute("src");
        video.load();

        if (Hls.isSupported()) {
          hls = new Hls({
            enableWorker: true,
            lowLatencyMode: false,
          });
          hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            hls?.loadSource(data.streamUrl);
          });
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            hls?.startLoad(0);
          });
          hls.on(Hls.Events.FRAG_BUFFERED, () => {
            setLoading(false);
            if (startsMuted && !didAutoPlay) {
              didAutoPlay = true;
              video.play().catch(() => undefined);
            }
          });
          hls.on(Hls.Events.ERROR, (_event, errorData) => {
            if (errorData.fatal) {
              setError(`Stream playback failed: ${errorData.details}`);
              setLoading(false);
            }
          });
          hls.attachMedia(video);
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = data.streamUrl;
          video.addEventListener(
            "loadedmetadata",
            () => {
              setLoading(false);
              if (startsMuted) {
                video.play().catch(() => undefined);
              }
            },
            { once: true }
          );
        } else {
          throw new Error("This browser cannot play HLS streams.");
        }
      } catch (streamError) {
        if (!cancelled) {
          setError(
            streamError instanceof Error
              ? streamError.message
              : "Could not load the stream."
          );
          setLoading(false);
        }
      }
    }

    loadStream();

    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [sourceEndpoint, startsMuted]);

  return (
    <div className="relative h-full w-full bg-black">
      <video
        ref={videoRef}
        className="h-full w-full bg-black object-contain"
        controls
        muted={startsMuted}
        playsInline
        poster={posterUrl}
        preload="metadata"
        title={title}
      />

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black text-sm font-medium text-white">
          Loading stream...
        </div>
      )}

      {provider && !loading && !error && (
        <div className="pointer-events-none absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-xs font-medium uppercase tracking-wide text-white">
          {provider}
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black px-6 text-center text-sm font-medium text-white">
          {error}
        </div>
      )}
    </div>
  );
}
