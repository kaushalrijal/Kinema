"use client";

import Hls, { ErrorTypes, Events } from "hls.js";
import Image from "next/image";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { PlayGlyph } from "@/components/ui/PlayButton";
import {
  fetchStream,
  type StreamSubtitleTrack,
} from "@/lib/streamClient";

interface KinemaVideoPlayerProps {
  posterUrl?: string;
  sourceEndpoint: string;
  title: string;
}

interface LevelOption {
  index: number;
  label: string;
  height: number;
  bitrate: number;
}

interface TrackOption {
  label: string;
  lang: string;
}

type MenuId = "quality" | "speed" | "captions" | "audio" | "more" | null;

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatRate(rate: number) {
  return rate === 1 ? "1×" : `${rate}×`;
}

/* ------------------------------ icons ---------------------------------- */

type IconProps = { className?: string };

const PlayIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M7 4.5v15l13-7.5-13-7.5z" />
  </svg>
);

const PauseIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <rect x="6" y="4.5" width="4" height="15" />
    <rect x="14" y="4.5" width="4" height="15" />
  </svg>
);

const ReplayIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 12a9 9 0 1 0 2.64-6.36" />
    <path d="M3 4v5h5" />
  </svg>
);

const SkipIcon = ({
  forward = false,
  className = "h-5 w-5",
}: IconProps & { forward?: boolean }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      transform={forward ? "translate(24 0) scale(-1 1)" : undefined}
    >
      <path d="M4 12a8 8 0 1 0 2.35-5.65" />
      <path d="M4 4v4.5h4.5" />
    </g>
    <text
      x="12.4"
      y="15.3"
      textAnchor="middle"
      fontSize="7.4"
      fontWeight="700"
      fill="currentColor"
      fontFamily="Poppins, system-ui, sans-serif"
    >
      10
    </text>
  </svg>
);

const VolumeIcon = ({ muted = false, className = "h-5 w-5" }: IconProps & { muted?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
    {muted ? (
      <>
        <path d="M16 9.5l5 5" />
        <path d="M21 9.5l-5 5" />
      </>
    ) : (
      <>
        <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
        <path d="M18.2 6.5a8 8 0 0 1 0 11" />
      </>
    )}
  </svg>
);

const FullscreenIcon = ({ exit = false, className = "h-5 w-5" }: IconProps & { exit?: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {exit ? (
      <>
        <path d="M9 4v5H4" />
        <path d="M15 4v5h5" />
        <path d="M9 20v-5H4" />
        <path d="M15 20v-5h5" />
      </>
    ) : (
      <>
        <path d="M4 9V4h5" />
        <path d="M20 9V4h-5" />
        <path d="M4 15v5h5" />
        <path d="M20 15v5h-5" />
      </>
    )}
  </svg>
);

const PipIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="5" width="18" height="14" rx="1" />
    <rect x="12" y="11" width="7" height="5" fill="currentColor" stroke="none" />
  </svg>
);

const CaptionsIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="5" width="18" height="14" rx="1" />
    <path d="M10.5 10.2a2.3 2.3 0 1 0 0 3.6" />
    <path d="M16.8 10.2a2.3 2.3 0 1 0 0 3.6" />
  </svg>
);

const MoreIcon = ({ className = "h-5 w-5" }: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);

const CheckIcon = ({ className = "h-4 w-4" }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

const AlertIcon = ({ className = "h-6 w-6" }: IconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 4l9 16H3z" />
    <path d="M12 10v4.5" />
    <circle cx="12" cy="17.2" r="0.6" fill="currentColor" />
  </svg>
);

/* ------------------------------ player --------------------------------- */

export default function KinemaVideoPlayer({
  posterUrl,
  sourceEndpoint,
  title,
}: KinemaVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const externalTrackRefs = useRef<Map<number, HTMLTrackElement>>(new Map());
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const excludedRef = useRef<string[]>([]);
  const lastEndpointRef = useRef("");
  const resumePositionRef = useRef(0);
  const audioChosenRef = useRef(false);
  const rateRef = useRef(1);
  const playingRef = useRef(false);
  const busyRef = useRef(false);
  const menuOpenRef = useRef(false);
  const pointerTypeRef = useRef("mouse");

  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [subtitles, setSubtitles] = useState<StreamSubtitleTrack[]>([]);
  const [retryNonce, setRetryNonce] = useState(0);
  const [mutedByAutoplay, setMutedByAutoplay] = useState(false);
  const [startsMuted] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("muted") === "1";
  });

  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPip, setIsPip] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);

  const [levels, setLevels] = useState<LevelOption[]>([]);
  const [qualityLevel, setQualityLevel] = useState(-1);
  const [activeLevel, setActiveLevel] = useState(-1);
  const [audioTracks, setAudioTracks] = useState<TrackOption[]>([]);
  const [audioTrackIndex, setAudioTrackIndex] = useState(0);
  const [hlsSubtitleTracks, setHlsSubtitleTracks] = useState<TrackOption[]>([]);
  const [captionKey, setCaptionKey] = useState("off");

  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const externalSubtitles = useMemo(
    () => subtitles.filter((subtitle) => Boolean(subtitle.url)),
    [subtitles]
  );

  playingRef.current = playing;
  busyRef.current = loading || buffering || Boolean(error) || !started;
  menuOpenRef.current = openMenu !== null;
  rateRef.current = rate;

  /* ---------------------------- toasts / controls ---------------------- */

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 1200);
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const wake = useCallback(() => {
    setControlsVisible(true);
    clearHideTimer();
    if (playingRef.current && !menuOpenRef.current && !busyRef.current) {
      hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
    }
  }, [clearHideTimer]);

  useEffect(() => {
    clearHideTimer();
    if (!started || !playing || openMenu !== null || loading || buffering || error) {
      setControlsVisible(true);
      return;
    }
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
    return clearHideTimer;
  }, [
    started,
    playing,
    openMenu,
    loading,
    buffering,
    error,
    clearHideTimer,
  ]);

  useEffect(() => {
    return () => {
      clearHideTimer();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [clearHideTimer]);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (
        target.closest("[data-player-menu]") ||
        target.closest("[data-menu-trigger]")
      ) {
        return;
      }
      setOpenMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [openMenu]);

  /* ------------------------- fullscreen / PiP state -------------------- */

  useEffect(() => {
    setPipSupported(Boolean(document.pictureInPictureEnabled));
    const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  useEffect(() => {
    if (!started) return;
    const video = videoRef.current;
    if (!video) return;
    const onEnterPip = () => setIsPip(true);
    const onLeavePip = () => setIsPip(false);
    video.addEventListener("enterpictureinpicture", onEnterPip);
    video.addEventListener("leavepictureinpicture", onLeavePip);
    return () => {
      video.removeEventListener("enterpictureinpicture", onEnterPip);
      video.removeEventListener("leavepictureinpicture", onLeavePip);
    };
  }, [started]);

  /* ----------------------------- captions ------------------------------ */

  const applyCaption = useCallback((key: string) => {
    setCaptionKey(key);
    const hls = hlsRef.current;
    if (key.startsWith("hls:")) {
      const index = Number(key.slice(4));
      if (hls) {
        hls.subtitleDisplay = true;
        hls.subtitleTrack = index;
      }
    } else if (hls) {
      hls.subtitleTrack = -1;
      hls.subtitleDisplay = false;
    }
  }, []);

  useEffect(() => {
    externalTrackRefs.current.forEach((element, index) => {
      const track = element.track;
      if (!track) return;
      try {
        track.mode = captionKey === `ext:${index}` ? "showing" : "disabled";
      } catch {
        // Track not ready yet; the next render will sync it.
      }
    });
    if (captionKey.startsWith("ext:")) {
      const hls = hlsRef.current;
      if (hls) {
        hls.subtitleTrack = -1;
        hls.subtitleDisplay = false;
      }
    }
  }, [captionKey, externalSubtitles, started]);

  /* --------------------------- playback rate --------------------------- */

  useEffect(() => {
    const video = videoRef.current;
    if (video) video.playbackRate = rate;
  }, [rate, started]);

  /* ----------------------------- load stream --------------------------- */

  useEffect(() => {
    if (!started) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    let hls: Hls | null = null;
    let didAutoPlay = false;
    let nativeMetadataHandler: (() => void) | null = null;
    let playlistBlobUrl: string | null = null;
    let networkRecoveries = 0;
    let mediaRecoveries = 0;

    const endpointChanged = lastEndpointRef.current !== sourceEndpoint;
    if (endpointChanged) {
      lastEndpointRef.current = sourceEndpoint;
      excludedRef.current = [];
      resumePositionRef.current = 0;
    }
    const isRetry =
      !endpointChanged && lastEndpointRef.current === sourceEndpoint && retryNonce > 0;
    const exclude = isRetry ? [...excludedRef.current] : [];
    const resumePosition = resumePositionRef.current;

    setError(null);
    setLoading(true);
    setBuffering(false);
    setProvider(null);
    setProviderId(null);
    setSubtitles([]);
    setLevels([]);
    setQualityLevel(-1);
    setActiveLevel(-1);
    setAudioTracks([]);
    setAudioTrackIndex(0);
    setHlsSubtitleTracks([]);
    setCaptionKey("off");
    setPlaying(false);
    setEnded(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setMutedByAutoplay(false);
    setOpenMenu(null);
    setHoverTime(null);
    audioChosenRef.current = false;
    externalTrackRefs.current.forEach((element) => {
      try {
        if (element.track) element.track.mode = "disabled";
      } catch {
        // ignore
      }
    });

    async function loadStream() {
      try {
        if (startsMuted) {
          video!.muted = true;
          video!.volume = 0;
        }

        const data = await fetchStream(sourceEndpoint, {
          refresh: isRetry,
          exclude,
        });

        if (cancelled) return;

        setProvider(data.provider);
        setProviderId(data.providerId || null);
        setSubtitles(data.subtitles || []);
        video!.pause();
        video!.removeAttribute("src");
        video!.load();
        video!.playbackRate = rateRef.current;

        const markReady = () => {
          if (!cancelled) setLoading(false);
        };

        const attemptPlay = () => {
          if (cancelled || didAutoPlay) return;
          didAutoPlay = true;
          const playPromise = video!.play();
          if (playPromise) {
            playPromise.catch((playError: unknown) => {
              const name =
                playError && typeof playError === "object" && "name" in playError
                  ? String((playError as { name?: unknown }).name)
                  : "";
              if (name === "NotAllowedError" && !video!.muted) {
                video!.muted = true;
                setMutedByAutoplay(true);
                video!.play().catch(() => undefined);
              } else if (name === "AbortError") {
                didAutoPlay = false;
              }
            });
          }
        };

        const isHlsStream =
          data.streamType === "hls" ||
          Boolean(data.masterPlaylist) ||
          /\.m3u8(\?|$)/i.test(data.streamUrl);

        if (isHlsStream && Hls.isSupported()) {
          hls = new Hls({
            autoStartLoad: false,
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 30,
            maxBufferLength: 30,
            maxMaxBufferLength: 60,
            startLevel: 0,
            startFragPrefetch: true,
            abrEwmaDefaultEstimate: 1_000_000,
            abrBandWidthFactor: 0.8,
            abrBandWidthUpFactor: 0.5,
          });
          hlsRef.current = hls;

          const pickPreferredAudio = () => {
            if (!hls || audioChosenRef.current) return;
            const tracks = hls.audioTracks || [];
            if (tracks.length === 0) return;
            const preferredIndex = tracks.findIndex(
              (track) =>
                /^(en|eng)$/i.test(track.lang || "") ||
                /english/i.test(track.name || "")
            );
            const targetIndex = preferredIndex >= 0 ? preferredIndex : 0;
            audioChosenRef.current = true;
            if (hls.audioTrack !== targetIndex) hls.audioTrack = targetIndex;
            setAudioTrackIndex(targetIndex);
          };

          const syncAudioTracks = () => {
            if (!hls) return;
            const tracks = hls.audioTracks || [];
            setAudioTracks(
              tracks.map((track, index) => ({
                label: track.name || track.lang || `Audio ${index + 1}`,
                lang: track.lang || "",
              }))
            );
            pickPreferredAudio();
          };

          const syncSubtitleTracks = () => {
            if (!hls) return;
            const tracks = hls.subtitleTracks || [];
            setHlsSubtitleTracks(
              tracks.map((track, index) => ({
                label: track.name || track.lang || `Subtitle ${index + 1}`,
                lang: track.lang || "",
              }))
            );
          };

          hls.on(Events.MEDIA_ATTACHED, () => {
            if (data.masterPlaylist) {
              playlistBlobUrl = URL.createObjectURL(
                new Blob([data.masterPlaylist], {
                  type: "application/vnd.apple.mpegurl",
                })
              );
              hls?.loadSource(playlistBlobUrl);
            } else {
              hls?.loadSource(data.streamUrl);
            }
          });

          hls.on(Events.MANIFEST_PARSED, () => {
            if (!hls) return;
            const levelList: LevelOption[] = (hls.levels || []).map(
              (level, index) => ({
                index,
                height: level.height || 0,
                bitrate: level.bitrate || 0,
                label: level.height
                  ? `${level.height}p`
                  : level.bitrate
                    ? `${Math.round(level.bitrate / 1000)} kbps`
                    : `Level ${index + 1}`,
              })
            );
            setLevels(levelList);
            setActiveLevel(hls.currentLevel >= 0 ? hls.currentLevel : 0);
            syncAudioTracks();
            syncSubtitleTracks();
            hls.subtitleDisplay = false;
            hls.subtitleTrack = -1;
            hls.startLoad(resumePosition > 0 ? resumePosition : 0);
            attemptPlay();
          });

          hls.on(Events.AUDIO_TRACKS_UPDATED, syncAudioTracks);
          hls.on(Events.SUBTITLE_TRACKS_UPDATED, syncSubtitleTracks);
          hls.on(Events.AUDIO_TRACK_SWITCHED, (_event, eventData) => {
            setAudioTrackIndex(eventData.id);
          });
          hls.on(Events.LEVEL_SWITCHED, (_event, eventData) => {
            setActiveLevel(eventData.level);
          });
          hls.on(Events.FRAG_BUFFERED, () => {
            markReady();
            attemptPlay();
          });
          hls.on(Events.ERROR, (_event, errorData) => {
            if (!errorData.fatal) return;
            if (cancelled) return;

            if (
              errorData.type === ErrorTypes.NETWORK_ERROR &&
              networkRecoveries < 2
            ) {
              networkRecoveries += 1;
              if (/manifest|level/i.test(errorData.details)) {
                resumePositionRef.current =
                  video!.currentTime > 0
                    ? video!.currentTime
                    : resumePositionRef.current;
                didAutoPlay = false;
                if (playlistBlobUrl) {
                  hls?.loadSource(playlistBlobUrl);
                } else {
                  hls?.loadSource(data.streamUrl);
                }
              } else {
                hls?.startLoad(
                  video!.currentTime > 0 ? video!.currentTime : undefined
                );
              }
              return;
            }

            if (
              errorData.type === ErrorTypes.MEDIA_ERROR &&
              mediaRecoveries < 2
            ) {
              mediaRecoveries += 1;
              hls?.recoverMediaError();
              return;
            }

            resumePositionRef.current =
              video!.currentTime > 0
                ? video!.currentTime
                : resumePositionRef.current;
            console.warn("Playback error:", errorData.details);
            setError(
              "This source stopped responding. Try again and Kinema will switch to another source."
            );
            setLoading(false);
            setBuffering(false);
          });

          hls.attachMedia(video!);
        } else if (
          isHlsStream &&
          video!.canPlayType("application/vnd.apple.mpegurl")
        ) {
          nativeMetadataHandler = () => {
            markReady();
            attemptPlay();
          };
          video!.addEventListener("loadedmetadata", nativeMetadataHandler, {
            once: true,
          });
          video!.src = data.streamUrl;
          video!.load();
        } else if (!isHlsStream) {
          nativeMetadataHandler = () => {
            markReady();
            attemptPlay();
          };
          video!.addEventListener("loadedmetadata", nativeMetadataHandler, {
            once: true,
          });
          video!.src = data.streamUrl;
          video!.load();
        } else {
          throw new Error("This browser cannot play HLS streams.");
        }
      } catch (streamError) {
        if (!cancelled) {
          console.warn("Stream resolution error:", streamError);
          setError(
            streamError instanceof Error && streamError.message
              ? streamError.message
              : "Could not load the stream."
          );
          setLoading(false);
          setBuffering(false);
        }
      }
    }

    loadStream();

    return () => {
      cancelled = true;
      if (playlistBlobUrl) URL.revokeObjectURL(playlistBlobUrl);
      if (nativeMetadataHandler) {
        video.removeEventListener("loadedmetadata", nativeMetadataHandler);
      }
      if (hlsRef.current === hls) hlsRef.current = null;
      hls?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, sourceEndpoint, retryNonce, startsMuted]);

  /* ------------------------------- actions ----------------------------- */

  const playVideo = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.ended) {
      video.currentTime = 0;
      setEnded(false);
    }
    video.play().catch((playError: unknown) => {
      const name =
        playError && typeof playError === "object" && "name" in playError
          ? String((playError as { name?: unknown }).name)
          : "";
      if (name === "NotAllowedError" && !video.muted) {
        video.muted = true;
        setMutedByAutoplay(true);
        video.play().catch(() => undefined);
      }
    });
  }, []);

  const togglePlay = useCallback(() => {
    if (!started) {
      setStarted(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) playVideo();
    else video.pause();
  }, [started, playVideo]);

  const seekTo = useCallback((target: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const clamped = Math.min(Math.max(0, target), video.duration);
    video.currentTime = clamped;
    setCurrentTime(clamped);
    if (video.ended && clamped < video.duration) setEnded(false);
  }, []);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration)) return;
      const target = Math.min(
        Math.max(0, video.currentTime + delta),
        video.duration
      );
      seekTo(target);
      showToast(`${delta > 0 ? "+" : "−"}${Math.abs(delta)}s`);
    },
    [seekTo, showToast]
  );

  const applyVolume = useCallback(
    (next: number, announce = false) => {
      const video = videoRef.current;
      if (!video) return;
      const clamped = Math.min(1, Math.max(0, next));
      video.volume = clamped;
      video.muted = clamped === 0;
      setVolume(clamped);
      setMuted(clamped === 0);
      if (announce) showToast(`Volume ${Math.round(clamped * 100)}%`);
    },
    [showToast]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      video.muted = false;
      if (video.volume === 0) {
        video.volume = 1;
        setVolume(1);
      }
      showToast("Unmuted");
    } else {
      video.muted = true;
      showToast("Muted");
    }
    setMuted(video.muted);
  }, [showToast]);

  const unmuteAfterAutoplay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    if (video.volume === 0) video.volume = 1;
    setVolume(video.volume);
    setMuted(false);
    setMutedByAutoplay(false);
  }, []);

  const chooseRate = useCallback(
    (value: number, closeMenu = true) => {
      const video = videoRef.current;
      if (video) video.playbackRate = value;
      setRate(value);
      if (closeMenu) setOpenMenu(null);
      showToast(`Speed ${formatRate(value)}`);
    },
    [showToast]
  );

  const chooseQuality = useCallback(
    (index: number) => {
      const hls = hlsRef.current;
      setQualityLevel(index);
      if (hls) hls.currentLevel = index;
      setOpenMenu(null);
      if (index === -1) {
        showToast("Auto quality");
      } else {
        const level = levels.find((item) => item.index === index);
        showToast(level ? `Quality ${level.label}` : "Quality changed");
      }
    },
    [levels, showToast]
  );

  const chooseAudio = useCallback(
    (index: number) => {
      const hls = hlsRef.current;
      audioChosenRef.current = true;
      if (hls) hls.audioTrack = index;
      setAudioTrackIndex(index);
      setOpenMenu(null);
      const label = audioTracks[index]?.label;
      if (label) showToast(`Audio: ${label}`);
    },
    [audioTracks, showToast]
  );

  const chooseCaptionFromMenu = useCallback(
    (key: string) => {
      applyCaption(key);
      setOpenMenu(null);
      if (key === "off") {
        showToast("Subtitles off");
      } else if (key.startsWith("hls:")) {
        const index = Number(key.slice(4));
        showToast(`Subtitles: ${hlsSubtitleTracks[index]?.label ?? "On"}`);
      } else {
        const index = Number(key.slice(4));
        showToast(`Subtitles: ${externalSubtitles[index]?.label ?? "On"}`);
      }
    },
    [applyCaption, externalSubtitles, hlsSubtitleTracks, showToast]
  );

  const cycleCaptions = useCallback(() => {
    const keys = [
      "off",
      ...hlsSubtitleTracks.map((_, index) => `hls:${index}`),
      ...externalSubtitles.map((_, index) => `ext:${index}`),
    ];
    if (keys.length <= 1) {
      showToast("No subtitles available");
      return;
    }
    const currentIndex = keys.indexOf(captionKey);
    const nextKey = keys[(currentIndex + 1) % keys.length];
    applyCaption(nextKey);
    if (nextKey === "off") {
      showToast("Subtitles off");
    } else if (nextKey.startsWith("hls:")) {
      showToast(
        `Subtitles: ${hlsSubtitleTracks[Number(nextKey.slice(4))]?.label ?? "On"}`
      );
    } else {
      showToast(
        `Subtitles: ${externalSubtitles[Number(nextKey.slice(4))]?.label ?? "On"}`
      );
    }
  }, [
    applyCaption,
    captionKey,
    externalSubtitles,
    hlsSubtitleTracks,
    showToast,
  ]);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    const video = videoRef.current;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (container?.requestFullscreen) {
        await container.requestFullscreen();
      } else if (video) {
        const legacy = video as HTMLVideoElement & {
          webkitEnterFullscreen?: () => void;
        };
        legacy.webkitEnterFullscreen?.();
      }
    } catch {
      // Fullscreen was blocked by the browser.
    }
  }, []);

  const togglePip = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Picture-in-picture was blocked by the browser.
    }
  }, []);

  const retry = useCallback(() => {
    if (providerId) {
      excludedRef.current = Array.from(
        new Set([...excludedRef.current, providerId])
      );
    }
    setRetryNonce((nonce) => nonce + 1);
  }, [providerId]);

  const toggleMenu = useCallback((menu: Exclude<MenuId, null>) => {
    setOpenMenu((previous) => (previous === menu ? null : menu));
    setControlsVisible(true);
  }, []);

  /* ------------------------------ keyboard ----------------------------- */

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const tag = target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

    const key = event.key;
    const lower = key.toLowerCase();

    if (openMenu && key === "Escape") {
      event.preventDefault();
      setOpenMenu(null);
      return;
    }

    if ((key === " " || key === "Enter") && tag === "BUTTON") return;

    if (!started) {
      if (key === " " || key === "Enter" || lower === "k") {
        event.preventDefault();
        setStarted(true);
      }
      return;
    }

    wake();

    switch (lower) {
      case " ":
      case "k":
        event.preventDefault();
        togglePlay();
        break;
      case "arrowright":
        event.preventDefault();
        seekBy(10);
        break;
      case "arrowleft":
        event.preventDefault();
        seekBy(-10);
        break;
      case "l":
        seekBy(10);
        break;
      case "j":
        seekBy(-10);
        break;
      case "arrowup": {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) break;
        applyVolume((video.muted ? 0 : video.volume) + 0.1, true);
        break;
      }
      case "arrowdown": {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) break;
        applyVolume((video.muted ? 0 : video.volume) - 0.1, true);
        break;
      }
      case "m":
        toggleMute();
        break;
      case "f":
        void toggleFullscreen();
        break;
      case "p":
        if (pipSupported) void togglePip();
        break;
      case "c":
        cycleCaptions();
        break;
      default:
        if (/^[0-9]$/.test(key)) {
          const video = videoRef.current;
          if (video && Number.isFinite(video.duration) && video.duration > 0) {
            const targetTime = (Number(key) / 10) * video.duration;
            seekTo(targetTime);
            showToast(formatTime(targetTime));
          }
        }
    }
  };

  /* ------------------------------- render ------------------------------ */

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent =
    duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  const qualityLabel =
    qualityLevel >= 0
      ? levels.find((level) => level.index === qualityLevel)?.label ?? "Auto"
      : "Auto";
  const activeLevelLabel = levels.find(
    (level) => level.index === activeLevel && level.height > 0
  )?.label;
  const hasQualityChoices = levels.length > 1;
  const captionsAvailable =
    hlsSubtitleTracks.length > 0 || externalSubtitles.length > 0;
  const hasAudioChoices = audioTracks.length > 1;

  const ctrlButton =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] max-[359px]:w-7 sm:h-9 sm:w-9";
  const ctrlTextButton =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-[2px] px-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] max-[359px]:px-1 sm:h-9 sm:text-xs";
  // Menus float over the video on desktop; on narrow screens they drop
  // below the film frame so a short 16:9 player never clips them.
  const panelClass =
    "hide-scrollbar absolute left-2 right-2 top-[calc(100%+8px)] z-40 max-h-[min(55vh,340px)] overflow-y-auto overscroll-contain rounded-[2px] border-2 border-white bg-[#0a0a0a] py-1 text-white shadow-[4px_4px_0_0_rgba(0,0,0,0.65)] sm:left-auto sm:right-3 sm:top-auto sm:bottom-[92px] sm:w-56";
  const menuHeader =
    "px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50";
  const menuItem = (selected: boolean) =>
    `flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:bg-white/15 ${
      selected ? "bg-white/5 text-white" : "text-white/85"
    }`;
  const showBottomControls = started && !error;
  const showCenterPlay =
    started && !error && !loading && !buffering && !playing;

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={`${title} player`}
      tabIndex={0}
      onPointerMove={wake}
      onPointerDown={(event) => {
        pointerTypeRef.current = event.pointerType || "mouse";
        wake();
      }}
      onTouchStart={wake}
      onFocusCapture={wake}
      onKeyDown={handleKeyDown}
      className={`kinema-player relative z-30 aspect-video w-full rounded-[2px] border-2 border-ink bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
        started && playing && !controlsVisible ? "cursor-none" : ""
      }`}
    >
      {!started ? (
        <>
          {posterUrl ? (
            <Image
              src={posterUrl}
              alt=""
              fill
              className="object-cover"
              unoptimized
              priority
            />
          ) : (
            <div className="absolute inset-0 bg-[#0a0a0a]" />
          )}
          <button
            type="button"
            onClick={() => setStarted(true)}
            aria-label={`Play ${title}`}
            className="group/play absolute inset-0 z-10 flex items-center justify-center focus-visible:outline-none"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-[2px] border-2 border-accent bg-accent text-on-accent transition-colors group-hover/play:border-accent-strong group-hover/play:bg-accent-strong group-focus-visible/play:ring-2 group-focus-visible/play:ring-white group-focus-visible/play:ring-offset-2 group-focus-visible/play:ring-offset-black">
              <PlayGlyph className="h-9 w-9" />
            </span>
          </button>
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex">
            <span className="max-w-full truncate rounded-[2px] border-2 border-white bg-[#0a0a0a] px-3 py-1.5 font-display text-xs uppercase leading-tight tracking-[0.04em] text-white sm:text-sm">
              {title}
            </span>
          </div>
        </>
      ) : (
        <>
          <video
            ref={videoRef}
            className="h-full w-full bg-black object-contain"
            playsInline
            poster={posterUrl}
            preload="metadata"
            title={title}
            onClick={() => {
              containerRef.current?.focus({ preventScroll: true });
              // On touch screens a tap wakes the controls; the play/pause
              // button owns playback so a tap never pauses by accident.
              if (pointerTypeRef.current === "touch") {
                wake();
                return;
              }
              togglePlay();
            }}
            onDoubleClick={() => void toggleFullscreen()}
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              setCurrentTime(video.currentTime);
              if (Number.isFinite(video.duration) && video.duration > 0) {
                setDuration(video.duration);
              }
            }}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              setDuration(
                Number.isFinite(video.duration) && video.duration > 0
                  ? video.duration
                  : 0
              );
              video.playbackRate = rateRef.current;
            }}
            onDurationChange={(event) => {
              const video = event.currentTarget;
              setDuration(
                Number.isFinite(video.duration) && video.duration > 0
                  ? video.duration
                  : 0
              );
            }}
            onProgress={(event) => {
              const video = event.currentTarget;
              try {
                if (video.buffered.length > 0) {
                  setBufferedEnd(video.buffered.end(video.buffered.length - 1));
                }
              } catch {
                // ignore
              }
            }}
            onPlaying={() => {
              setPlaying(true);
              setEnded(false);
              setLoading(false);
              setBuffering(false);
            }}
            onPlay={() => {
              setPlaying(true);
              setEnded(false);
            }}
            onPause={() => {
              setPlaying(false);
              setBuffering(false);
            }}
            onWaiting={() => {
              setBuffering(true);
            }}
            onCanPlay={() => setBuffering(false)}
            onEnded={() => {
              setPlaying(false);
              setEnded(true);
              setControlsVisible(true);
            }}
            onVolumeChange={(event) => {
              const video = event.currentTarget;
              setVolume(video.volume);
              setMuted(video.muted);
            }}
            onError={() => {
              if (!loading && provider) {
                resumePositionRef.current =
                  videoRef.current && videoRef.current.currentTime > 0
                    ? videoRef.current.currentTime
                    : resumePositionRef.current;
                setError(
                  "This source stopped responding. Try again and Kinema will switch to another source."
                );
                setLoading(false);
                setBuffering(false);
              }
            }}
          >
            {externalSubtitles.map((subtitle, index) => (
              <track
                key={`${subtitle.url}-${index}`}
                kind="subtitles"
                label={subtitle.label}
                srcLang={subtitle.language || "en"}
                src={subtitle.url}
                ref={(element) => {
                  if (element) externalTrackRefs.current.set(index, element);
                  else externalTrackRefs.current.delete(index);
                }}
              />
            ))}
          </video>

          {/* Top chips: title + source */}
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2 transition-opacity duration-200 sm:p-3 ${
              controlsVisible && !error ? "opacity-100" : "opacity-0"
            }`}
          >
            <span className="max-w-[68%] truncate rounded-[2px] border-2 border-white/25 bg-black/75 px-2.5 py-1 font-display text-[11px] uppercase leading-tight tracking-[0.06em] text-white backdrop-blur-sm">
              {title}
            </span>
            {provider && (
              <span className="shrink-0 rounded-[2px] border-2 border-white/25 bg-black/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/85 backdrop-blur-sm">
                via {provider}
              </span>
            )}
          </div>

          {/* Loading / buffering */}
          {(loading || buffering) && !error && (
            <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/35">
              <div className="player-spinner" aria-hidden="true" />
              <span className="rounded-[2px] border-2 border-white/25 bg-black/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
                {loading
                  ? provider
                    ? `Loading from ${provider}…`
                    : "Loading stream…"
                  : "Buffering…"}
              </span>
            </div>
          )}

          {/* Paused / ended center control */}
          {showCenterPlay && (
            <button
              type="button"
              onClick={() => {
                containerRef.current?.focus({ preventScroll: true });
                playVideo();
              }}
              aria-label={ended ? `Replay ${title}` : `Play ${title}`}
              className="absolute left-1/2 top-1/2 z-20 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[2px] border-2 border-white bg-black/70 text-white transition-colors hover:border-accent hover:bg-accent hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:h-16 sm:w-16"
            >
              {ended ? (
                <ReplayIcon className="h-7 w-7" />
              ) : (
                <PlayIcon className="h-7 w-7" />
              )}
            </button>
          )}

          {/* Unmute after autoplay fallback */}
          {mutedByAutoplay && !error && (
            <button
              type="button"
              onClick={unmuteAfterAutoplay}
              className="absolute bottom-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[2px] border-2 border-white bg-[#0a0a0a] px-3.5 py-2 text-xs font-bold uppercase tracking-[0.12em] text-white shadow-[3px_3px_0_0_rgba(0,0,0,0.6)] transition-colors hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <VolumeIcon muted className="h-4 w-4" />
              Tap to unmute
            </button>
          )}

          {/* Transient feedback */}
          {toast && !error && (
            <div
              aria-live="polite"
              className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded-[2px] border-2 border-white/25 bg-black/85 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur-sm"
            >
              {toast}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-[#0a0a0a]/95 px-5 py-6 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-[2px] border-2 border-white/40 text-white">
                <AlertIcon className="h-6 w-6" />
              </span>
              <div className="space-y-1.5">
                <p className="font-display text-sm uppercase tracking-[0.04em] text-white sm:text-base">
                  Playback unavailable
                </p>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-white/70 sm:text-sm">
                  {error}
                </p>
              </div>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-2 rounded-[2px] border-2 border-accent bg-accent px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-on-accent transition-colors hover:border-accent-strong hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a]"
              >
                <ReplayIcon className="h-4 w-4" />
                {providerId ? "Try another source" : "Retry"}
              </button>
            </div>
          )}

          {/* Bottom controls */}
          {showBottomControls && (
            <div
              className={`absolute inset-x-0 bottom-0 z-30 transition-all duration-200 ${
                controlsVisible
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-2 opacity-0"
              }`}
            >
              <div className="player-rail" aria-hidden="true" />
              <div className="bg-[#0a0a0a]/95 px-2 pb-2 pt-1.5 backdrop-blur-sm sm:px-3">
                {/* Seek bar */}
                <div
                  className="group/seek relative mb-1.5 flex h-5 items-center rounded-[1px] px-1 focus-within:ring-2 focus-within:ring-white/70 focus-within:ring-offset-2 focus-within:ring-offset-[#0a0a0a]"
                  onPointerMove={(event) => {
                    if (!duration || !Number.isFinite(duration)) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    const ratio = Math.min(
                      1,
                      Math.max(0, (event.clientX - rect.left) / rect.width)
                    );
                    setHoverTime(ratio * duration);
                  }}
                  onPointerLeave={() => setHoverTime(null)}
                >
                  {hoverTime !== null && duration > 0 && (
                    <div
                      className="pointer-events-none absolute -top-8 z-40 -translate-x-1/2 rounded-[2px] border-2 border-white bg-[#0a0a0a] px-2 py-0.5 text-[11px] font-bold tabular-nums text-white"
                      style={{ left: `${(hoverTime / duration) * 100}%` }}
                    >
                      {formatTime(hoverTime)}
                    </div>
                  )}
                  <div className="relative h-1.5 w-full overflow-hidden rounded-[1px] bg-white/25">
                    <div
                      className="absolute inset-y-0 left-0 bg-white/40"
                      style={{ width: `${bufferedPercent}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-[#3b82f6]"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-[1px] bg-[#3b82f6] ring-2 ring-white transition-transform group-hover/seek:scale-y-125"
                    style={{ left: `${progressPercent}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={
                      duration > 0 && Number.isFinite(duration) ? duration : 100
                    }
                    step={1}
                    value={
                      duration > 0 ? Math.min(currentTime, duration) : 0
                    }
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      seekTo(value);
                    }}
                    disabled={!duration || !Number.isFinite(duration)}
                    aria-label="Seek"
                    aria-valuetext={`${formatTime(currentTime)} of ${formatTime(
                      duration
                    )}`}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
                  />
                </div>

                {/* Control row */}
                <div className="flex items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-0.5 sm:gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        containerRef.current?.focus({ preventScroll: true });
                        togglePlay();
                      }}
                      aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}
                      title={ended ? "Replay (k)" : playing ? "Pause (k)" : "Play (k)"}
                      className={ctrlButton}
                    >
                      {ended ? (
                        <ReplayIcon className="h-5 w-5" />
                      ) : playing ? (
                        <PauseIcon className="h-5 w-5" />
                      ) : (
                        <PlayIcon className="h-5 w-5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(-10)}
                      aria-label="Back 10 seconds"
                      title="Back 10 seconds (j)"
                      className={ctrlButton}
                    >
                      <SkipIcon className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => seekBy(10)}
                      aria-label="Forward 10 seconds"
                      title="Forward 10 seconds (l)"
                      className={ctrlButton}
                    >
                      <SkipIcon forward className="h-5 w-5" />
                    </button>

                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={muted ? "Unmute" : "Mute"}
                        title={muted ? "Unmute (m)" : "Mute (m)"}
                        className={ctrlButton}
                      >
                        <VolumeIcon muted={muted || volume === 0} className="h-5 w-5" />
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={muted ? 0 : volume}
                        onChange={(event) =>
                          applyVolume(Number(event.target.value))
                        }
                        aria-label="Volume"
                        className="player-volume hidden h-8 w-20 cursor-pointer accent-[#3b82f6] md:block"
                      />
                    </div>

                    <span className="hidden select-none whitespace-nowrap pl-1 text-[11px] font-medium tabular-nums text-white/90 min-[360px]:inline sm:text-xs">
                      {formatTime(currentTime)}
                      <span className="hidden text-white/55 sm:inline">
                        {" "}
                        / {formatTime(duration)}
                      </span>
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                    {/* Quality */}
                    {hasQualityChoices && (
                      <div className="relative">
                        <button
                          type="button"
                          data-menu-trigger
                          onClick={() => toggleMenu("quality")}
                          aria-haspopup="menu"
                          aria-expanded={openMenu === "quality"}
                          aria-label={`Video quality: ${qualityLabel}`}
                          title="Video quality"
                          className={ctrlTextButton}
                        >
                          {qualityLabel}
                        </button>
                      </div>
                    )}

                    {/* Speed (desktop / tablet) */}
                    <div className="relative hidden sm:block">
                      <button
                        type="button"
                        data-menu-trigger
                        onClick={() => toggleMenu("speed")}
                        aria-haspopup="menu"
                        aria-expanded={openMenu === "speed"}
                        aria-label={`Playback speed: ${formatRate(rate)}`}
                        title="Playback speed"
                        className={ctrlTextButton}
                      >
                        {formatRate(rate)}
                      </button>
                    </div>

                    {/* Captions */}
                    {captionsAvailable && (
                      <div className="relative">
                        <button
                          type="button"
                          data-menu-trigger
                          onClick={() => toggleMenu("captions")}
                          aria-haspopup="menu"
                          aria-expanded={openMenu === "captions"}
                          aria-label={`Subtitles: ${
                            captionKey === "off" ? "Off" : "On"
                          }`}
                          title="Subtitles (c)"
                          className={`${ctrlButton} ${
                            captionKey !== "off" ? "text-[#60a5fa]" : ""
                          }`}
                        >
                          <CaptionsIcon className="h-5 w-5" />
                        </button>
                      </div>
                    )}

                    {/* Audio (desktop / tablet) */}
                    {hasAudioChoices && (
                      <div className="relative hidden sm:block">
                        <button
                          type="button"
                          data-menu-trigger
                          onClick={() => toggleMenu("audio")}
                          aria-haspopup="menu"
                          aria-expanded={openMenu === "audio"}
                          aria-label={`Audio track: ${
                            audioTracks[audioTrackIndex]?.label ?? "Audio"
                          }`}
                          title="Audio track"
                          className={ctrlTextButton}
                        >
                          {audioTracks[audioTrackIndex]?.lang?.toUpperCase() ||
                            "Audio"}
                        </button>
                      </div>
                    )}

                    {/* More (mobile): speed, audio, PiP */}
                    <div className="relative sm:hidden">
                      <button
                        type="button"
                        data-menu-trigger
                        onClick={() => toggleMenu("more")}
                        aria-haspopup="menu"
                        aria-expanded={openMenu === "more"}
                        aria-label="More playback settings"
                        title="More settings"
                        className={ctrlButton}
                      >
                        <MoreIcon className="h-5 w-5" />
                      </button>
                    </div>

                    {/* PiP (desktop / tablet) */}
                    {pipSupported && (
                      <button
                        type="button"
                        onClick={() => void togglePip()}
                        aria-label={
                          isPip
                            ? "Exit picture in picture"
                            : "Picture in picture"
                        }
                        title="Picture in picture (p)"
                        className={`${ctrlButton} hidden sm:inline-flex`}
                      >
                        <PipIcon className="h-5 w-5" />
                      </button>
                    )}

                    {/* Fullscreen */}
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                      title={isFullscreen ? "Exit fullscreen (f)" : "Fullscreen (f)"}
                      className={ctrlButton}
                    >
                      <FullscreenIcon exit={isFullscreen} className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Settings menus (single overlay anchored to the film frame) */}
          {openMenu === "quality" && hasQualityChoices && (
            <div
              data-player-menu
              role="menu"
              aria-label="Video quality"
              className={panelClass}
            >
              <div className={menuHeader}>Quality</div>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={qualityLevel === -1}
                onClick={() => chooseQuality(-1)}
                className={menuItem(qualityLevel === -1)}
              >
                <span>
                  Auto{activeLevelLabel ? ` · ${activeLevelLabel}` : ""}
                </span>
                {qualityLevel === -1 && (
                  <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                )}
              </button>
              {[...levels]
                .sort(
                  (a, b) => b.height - a.height || b.bitrate - a.bitrate
                )
                .map((level) => (
                  <button
                    key={level.index}
                    type="button"
                    role="menuitemradio"
                    aria-checked={qualityLevel === level.index}
                    onClick={() => chooseQuality(level.index)}
                    className={menuItem(qualityLevel === level.index)}
                  >
                    <span>{level.label}</span>
                    <span className="flex items-center gap-2">
                      {level.bitrate > 0 && (
                        <span className="text-[10px] tabular-nums text-white/45">
                          {Math.round(level.bitrate / 1000)}k
                        </span>
                      )}
                      {qualityLevel === level.index && (
                        <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                      )}
                    </span>
                  </button>
                ))}
            </div>
          )}

          {openMenu === "speed" && (
            <div
              data-player-menu
              role="menu"
              aria-label="Playback speed"
              className={panelClass}
            >
              <div className={menuHeader}>Playback speed</div>
              {SPEED_OPTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={rate === value}
                  onClick={() => chooseRate(value)}
                  className={menuItem(rate === value)}
                >
                  <span>{value === 1 ? "Normal" : formatRate(value)}</span>
                  {rate === value && (
                    <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                  )}
                </button>
              ))}
            </div>
          )}

          {openMenu === "captions" && captionsAvailable && (
            <div
              data-player-menu
              role="menu"
              aria-label="Subtitles"
              className={panelClass}
            >
              <div className={menuHeader}>Subtitles</div>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={captionKey === "off"}
                onClick={() => chooseCaptionFromMenu("off")}
                className={menuItem(captionKey === "off")}
              >
                <span>Off</span>
                {captionKey === "off" && (
                  <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                )}
              </button>
              {hlsSubtitleTracks.map((track, index) => {
                const key = `hls:${index}`;
                return (
                  <button
                    key={key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={captionKey === key}
                    onClick={() => chooseCaptionFromMenu(key)}
                    className={menuItem(captionKey === key)}
                  >
                    <span>{track.label}</span>
                    <span className="flex items-center gap-2">
                      {track.lang && (
                        <span className="text-[10px] uppercase tracking-wide text-white/45">
                          {track.lang}
                        </span>
                      )}
                      {captionKey === key && (
                        <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                      )}
                    </span>
                  </button>
                );
              })}
              {externalSubtitles.map((track, index) => {
                const key = `ext:${index}`;
                return (
                  <button
                    key={key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={captionKey === key}
                    onClick={() => chooseCaptionFromMenu(key)}
                    className={menuItem(captionKey === key)}
                  >
                    <span>{track.label}</span>
                    <span className="flex items-center gap-2">
                      {track.language && (
                        <span className="text-[10px] uppercase tracking-wide text-white/45">
                          {track.language}
                        </span>
                      )}
                      {captionKey === key && (
                        <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {openMenu === "audio" && hasAudioChoices && (
            <div
              data-player-menu
              role="menu"
              aria-label="Audio track"
              className={panelClass}
            >
              <div className={menuHeader}>Audio</div>
              {audioTracks.map((track, index) => (
                <button
                  key={`${track.label}-${index}`}
                  type="button"
                  role="menuitemradio"
                  aria-checked={audioTrackIndex === index}
                  onClick={() => chooseAudio(index)}
                  className={menuItem(audioTrackIndex === index)}
                >
                  <span>{track.label}</span>
                  <span className="flex items-center gap-2">
                    {track.lang && (
                      <span className="text-[10px] uppercase tracking-wide text-white/45">
                        {track.lang}
                      </span>
                    )}
                    {audioTrackIndex === index && (
                      <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}

          {openMenu === "more" && (
            <div
              data-player-menu
              role="menu"
              aria-label="More playback settings"
              className={panelClass}
            >
              <div className={menuHeader}>Speed</div>
              <div className="grid grid-cols-3 gap-1 px-2 pb-2">
                {SPEED_OPTIONS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={rate === value}
                    onClick={() => chooseRate(value)}
                    className={`rounded-[2px] border-2 px-1 py-2 text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      rate === value
                        ? "border-white bg-white text-black"
                        : "border-white/25 text-white hover:border-white/60"
                    }`}
                  >
                    {formatRate(value)}
                  </button>
                ))}
              </div>
              {hasAudioChoices && (
                <>
                  <div className={menuHeader}>Audio</div>
                  {audioTracks.map((track, index) => (
                    <button
                      key={`${track.label}-${index}`}
                      type="button"
                      role="menuitemradio"
                      aria-checked={audioTrackIndex === index}
                      onClick={() => chooseAudio(index)}
                      className={menuItem(audioTrackIndex === index)}
                    >
                      <span>{track.label}</span>
                      {audioTrackIndex === index && (
                        <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                      )}
                    </button>
                  ))}
                </>
              )}
              {pipSupported && (
                <>
                  <div className={menuHeader}>Window</div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      void togglePip();
                    }}
                    className={menuItem(isPip)}
                  >
                    <span>
                      {isPip
                        ? "Exit picture in picture"
                        : "Picture in picture"}
                    </span>
                    <PipIcon className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
