"use client";

import Hls, { ErrorTypes, Events } from "hls.js";
import Image from "next/image";
import Link from "next/link";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { PlayGlyph } from "@/components/ui/PlayButton";
import {
  fetchAudioOptions,
  fetchSourceOptions,
  fetchStream,
  StreamRequestError,
  type AudioOption,
  type SourceOption,
  type StreamAudioTrack,
  type StreamSubtitleTrack,
} from "@/lib/streamClient";
import SubtitleAppearanceDialog from "./SubtitleAppearanceDialog";
import {
  DEFAULT_SUBTITLE_STYLE,
  loadSubtitleStyle,
  saveSubtitleStyle,
  subtitleStyleToCssVars,
  type SubtitleStyle,
} from "./subtitleStyle";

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

interface CaptionOption {
  key: string;
  label: string;
  lang: string;
  source: "provider" | "external";
}

interface PlayerErrorState {
  kind: "unavailable" | "network" | "playback" | "error";
  message: string;
  providers?: string[];
}

type MenuId =
  | "quality"
  | "speed"
  | "captions"
  | "audio"
  | "download"
  | "more"
  | null;

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const PLAYBACK_ERROR_MESSAGE =
  "This source stopped responding. Try again and Kinema will switch to another source.";

const LANG_ALIASES: Record<string, string> = {
  eng: "en",
  english: "en",
  spa: "es",
  spanish: "es",
  fra: "fr",
  fre: "fr",
  french: "fr",
  deu: "de",
  ger: "de",
  german: "de",
  ita: "it",
  italian: "it",
  por: "pt",
  portuguese: "pt",
  pob: "pt-br",
  rus: "ru",
  russian: "ru",
  ukr: "uk",
  ukrainian: "uk",
  ara: "ar",
  arabic: "ar",
  hin: "hi",
  hindi: "hi",
  tam: "ta",
  tamil: "ta",
  tel: "te",
  telugu: "te",
  mal: "ml",
  malayalam: "ml",
  kan: "kn",
  kannada: "kn",
  ben: "bn",
  bengali: "bn",
  jpn: "ja",
  japanese: "ja",
  kor: "ko",
  korean: "ko",
  zho: "zh",
  zht: "zh-hant",
  zhe: "zh-hant",
  chi: "zh",
  chinese: "zh",
  pol: "pl",
  polish: "pl",
  nld: "nl",
  dut: "nl",
  dutch: "nl",
  swe: "sv",
  swedish: "sv",
  nor: "no",
  norwegian: "no",
  dan: "da",
  danish: "da",
  fin: "fi",
  finnish: "fi",
  ell: "el",
  gre: "el",
  greek: "el",
  tur: "tr",
  turkish: "tr",
  heb: "he",
  hebrew: "he",
  fas: "fa",
  per: "fa",
  persian: "fa",
  ces: "cs",
  cze: "cs",
  czech: "cs",
  hun: "hu",
  hungarian: "hu",
  ron: "ro",
  rum: "ro",
  romanian: "ro",
  tha: "th",
  thai: "th",
  vie: "vi",
  vietnamese: "vi",
  ind: "id",
  indonesian: "id",
  msa: "ms",
  may: "ms",
  malay: "ms",
  fil: "fil",
  tagalog: "fil",
  original: "und",
  auto: "und",
  ost: "und",
};

function normalizeLang(raw: string) {
  const value = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  if (!value) return "";
  if (LANG_ALIASES[value]) return LANG_ALIASES[value];
  const base = value.split("-")[0];
  return LANG_ALIASES[base] || base;
}

function slugifyLang(raw: string) {
  return (
    normalizeLang(raw)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "audio"
  );
}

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

/** Quality names stay honest: 4K starts at 2160, 8K at 4320. */
function formatQualityLabel(height: number) {
  if (!Number.isFinite(height) || height <= 0) return "";
  if (height >= 4320) return "8K";
  if (height >= 2160) return "4K";
  return `${Math.round(height)}p`;
}

/** Subtitles arrive as WebVTT cue markup; we render them ourselves. */
function cleanCueText(raw: string) {
  let text = String(raw || "").replace(/\{\\[^}]*\}/g, "");
  text = text.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div)>/gi, "\n");
  if (typeof DOMParser !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(text, "text/html");
      text = doc.body.textContent || "";
    } catch {
      text = text.replace(/<[^>]+>/g, "");
    }
  } else {
    text = text.replace(/<[^>]+>/g, "");
  }
  return text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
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

const DownloadIcon = ({ className = "h-5 w-5" }: IconProps) => (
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
    <path d="M12 4v10" />
    <path d="M8 10.5l4 4 4-4" />
    <path d="M4.5 19h15" />
  </svg>
);

const ChevronRightIcon = ({ className = "h-4 w-4" }: IconProps) => (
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
    <path d="M9 5l7 7-7 7" />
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

const ReelOffIcon = ({ className = "h-6 w-6" }: IconProps) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="16" cy="16" r="10.5" />
    <circle cx="16" cy="16" r="2.2" fill="currentColor" stroke="none" />
    <circle cx="16" cy="9.3" r="2" />
    <circle cx="10.5" cy="19.4" r="2" />
    <circle cx="21.5" cy="19.4" r="2" />
    <path d="M5.5 5.5l21 21" strokeWidth="2.5" />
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
  const captionsButtonRef = useRef<HTMLButtonElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const externalTrackRefs = useRef<Map<number, HTMLTrackElement>>(new Map());
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const excludedRef = useRef<string[]>([]);
  const lastEndpointRef = useRef("");
  const lastRetryNonceRef = useRef(0);
  const resumePositionRef = useRef(0);
  const resumePlayRef = useRef(true);
  const audioChosenRef = useRef(false);
  const pendingAudioSwitchRef = useRef(false);
  const pendingSourceSwitchRef = useRef(false);
  const sourcesRequestGenerationRef = useRef(0);
  const sourcesLoadingRef = useRef(false);
  const captionPrefRef = useRef<string | null>(null);
  const preferredAudioLanguageRef = useRef<string | null>(null);
  const audioOptionsInFlightRef = useRef(false);
  const audioOptionsLoadedRef = useRef(false);
  const audioOptionsMeowLoadedRef = useRef(false);
  const audioOptionsMeowRefreshRef = useRef(false);
  const audioOptionsGenerationRef = useRef(0);
  const serverAudioTracksRef = useRef<StreamAudioTrack[]>([]);
  const rateRef = useRef(1);
  const playingRef = useRef(false);
  const busyRef = useRef(false);
  const menuOpenRef = useRef(false);
  const pointerTypeRef = useRef("mouse");

  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState<PlayerErrorState | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const [selectedSource, setSelectedSource] = useState<{
    endpoint: string;
    id: string;
    label: string;
  } | null>(null);
  const [switchingSource, setSwitchingSource] = useState<SourceOption | null>(
    null
  );
  const [sourceOptions, setSourceOptions] = useState<SourceOption[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesLoaded, setSourcesLoaded] = useState(false);
  const [sourcesError, setSourcesError] = useState(false);
  const [streamMaxHeight, setStreamMaxHeight] = useState<number | null>(null);
  const [subtitles, setSubtitles] = useState<StreamSubtitleTrack[]>([]);
  const [serverAudioTracks, setServerAudioTracks] = useState<
    StreamAudioTrack[]
  >([]);
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [audioOptions, setAudioOptions] = useState<AudioOption[]>([]);
  const [audioOptionsLoading, setAudioOptionsLoading] = useState(false);
  const [audioOptionsLoaded, setAudioOptionsLoaded] = useState(false);
  const [audioOptionsSearchingMore, setAudioOptionsSearchingMore] =
    useState(false);
  const [selectedAudio, setSelectedAudio] = useState<AudioOption | null>(null);
  const [switchingAudio, setSwitchingAudio] = useState<AudioOption | null>(null);
  const [audioRequest, setAudioRequest] = useState<AudioOption | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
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
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle | null>(null);
  const [subtitleDialogOpen, setSubtitleDialogOpen] = useState(false);
  const [subtitleText, setSubtitleText] = useState("");

  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [captionQuery, setCaptionQuery] = useState("");
  const [audioQuery, setAudioQuery] = useState("");

  const activeSourceId =
    selectedSource && selectedSource.endpoint === sourceEndpoint
      ? selectedSource.id
      : undefined;
  const activeSourceLabel =
    selectedSource && selectedSource.endpoint === sourceEndpoint
      ? selectedSource.label
      : undefined;
  const activeSubtitleStyle = subtitleStyle ?? DEFAULT_SUBTITLE_STYLE;

  const externalSubtitles = useMemo(
    () => subtitles.filter((subtitle) => Boolean(subtitle.url)),
    [subtitles]
  );

  const captionOptions = useMemo<CaptionOption[]>(() => {
    const externalLangs = new Set(
      externalSubtitles
        .map((track) => normalizeLang(track.language || track.label))
        .filter(Boolean)
    );
    const options: CaptionOption[] = [
      ...externalSubtitles.map((track, index) => ({
        key: `ext:${index}`,
        label: track.label,
        lang: track.language,
        source: "external" as const,
      })),
      ...hlsSubtitleTracks
        .map((track, index) => ({ track, index }))
        .filter(
          ({ track }) =>
            !externalLangs.has(normalizeLang(track.lang || track.label))
        )
        .map(({ track, index }) => ({
          key: `hls:${index}`,
          label: track.label,
          lang: track.lang,
          source: "provider" as const,
        })),
    ];
    return options.sort(
      (a, b) =>
        a.label.localeCompare(b.label) ||
        (a.source === b.source ? 0 : a.source === "external" ? -1 : 1)
    );
  }, [externalSubtitles, hlsSubtitleTracks]);

  const filteredCaptionOptions = useMemo(() => {
    const query = captionQuery.trim().toLowerCase();
    if (!query) return captionOptions;
    return captionOptions.filter(
      (option) =>
        option.label.toLowerCase().includes(query) ||
        option.lang.toLowerCase().includes(query) ||
        normalizeLang(option.lang).includes(query)
    );
  }, [captionOptions, captionQuery]);

  playingRef.current = playing;
  busyRef.current =
    loading || buffering || Boolean(error) || !started || Boolean(switchingSource);
  menuOpenRef.current = openMenu !== null || subtitleDialogOpen;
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
    if (
      !started ||
      !playing ||
      openMenu !== null ||
      subtitleDialogOpen ||
      loading ||
      buffering ||
      error ||
      switchingSource
    ) {
      setControlsVisible(true);
      return;
    }
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3000);
    return clearHideTimer;
  }, [
    started,
    playing,
    openMenu,
    subtitleDialogOpen,
    loading,
    buffering,
    error,
    switchingSource,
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

  // Load the saved appearance after mount so server and client markup match,
  // then persist every change for the next title.
  useEffect(() => {
    setSubtitleStyle(loadSubtitleStyle());
  }, []);

  useEffect(() => {
    if (subtitleStyle) saveSubtitleStyle(subtitleStyle);
  }, [subtitleStyle]);

  const applyCaption = useCallback((key: string) => {
    setCaptionKey(key);
    const hls = hlsRef.current;
    if (key.startsWith("hls:")) {
      const index = Number(key.slice(4));
      if (hls) {
        // Render captions ourselves: keep the track loaded but hidden from
        // the browser's native cue renderer.
        hls.subtitleDisplay = false;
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
        // "hidden" loads cues and keeps activeCues updated without painting
        // the browser's native captions.
        track.mode = captionKey === `ext:${index}` ? "hidden" : "disabled";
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

  // Keep hls.js's selected subtitle track in sync after manifest updates and
  // when a caption preference is restored following an audio switch.
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls) return;
    if (captionKey.startsWith("hls:")) {
      const index = Number(captionKey.slice(4));
      if (Number.isFinite(index)) {
        hls.subtitleDisplay = false;
        hls.subtitleTrack = index;
      }
    } else {
      hls.subtitleTrack = -1;
      hls.subtitleDisplay = false;
    }
  }, [captionKey, hlsSubtitleTracks, started]);

  // Re-apply the viewer's chosen subtitle language after the stream reloads
  // (for example when switching audio to another provider).
  useEffect(() => {
    if (!started) return;
    const pref = captionPrefRef.current;
    if (!pref) return;
    const match = captionOptions.find(
      (option) => normalizeLang(option.lang || option.label) === pref
    );
    if (match && captionKey !== match.key) {
      applyCaption(match.key);
    }
  }, [captionOptions, captionKey, started, applyCaption]);

  // Read the active cue text from the hidden text tracks so our overlay can
  // apply the viewer's size / colour / background choices.
  useEffect(() => {
    if (!started || captionKey === "off") {
      setSubtitleText("");
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    setSubtitleText("");
    let lastText = "";
    const readActiveCues = () => {
      const tracks = video.textTracks;
      const chunks: string[] = [];
      for (let i = 0; i < tracks.length; i += 1) {
        const track = tracks[i];
        if (track.kind !== "subtitles" && track.kind !== "captions") continue;
        if (track.mode === "disabled") continue;
        const active = track.activeCues;
        if (!active) continue;
        for (let j = 0; j < active.length; j += 1) {
          const cue = active[j] as VTTCue;
          const cleaned = cleanCueText(cue?.text || "");
          if (cleaned) chunks.push(cleaned);
        }
      }
      const next = chunks.join("\n");
      if (next !== lastText) {
        lastText = next;
        setSubtitleText(next);
      }
    };
    readActiveCues();
    const interval = setInterval(readActiveCues, 100);
    const mediaEvents = [
      "timeupdate",
      "seeked",
      "play",
      "pause",
      "playing",
      "loadedmetadata",
      "canplay",
    ];
    mediaEvents.forEach((event) =>
      video.addEventListener(event, readActiveCues)
    );
    return () => {
      clearInterval(interval);
      mediaEvents.forEach((event) =>
        video.removeEventListener(event, readActiveCues)
      );
    };
  }, [started, captionKey, externalSubtitles, hlsSubtitleTracks, subtitles]);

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
      resumePlayRef.current = true;
      setSelectedSource(null);
      setSwitchingSource(null);
      setSourceOptions([]);
      setSourcesLoaded(false);
      setSourcesLoading(false);
      setSourcesError(false);
      sourcesRequestGenerationRef.current += 1;
      sourcesLoadingRef.current = false;
    }
    const isRetry =
      !endpointChanged &&
      retryNonce > 0 &&
      retryNonce !== lastRetryNonceRef.current;
    lastRetryNonceRef.current = retryNonce;
    const requestedAudio = endpointChanged ? null : audioRequest;
    const exclude = isRetry ? [...excludedRef.current] : [];
    const resumePosition = resumePositionRef.current;
    const shouldAutoPlay = resumePlayRef.current;

    // The previous effect (and its HLS instance) is already cleaned up here;
    // clear the cross-provider switch guard so the replacement stream's ready
    // event can dismiss the switching overlay.
    pendingAudioSwitchRef.current = false;
    pendingSourceSwitchRef.current = false;

    setError(null);
    setLoading(true);
    setBuffering(false);
    setProvider(null);
    setProviderId(null);
    setStreamMaxHeight(null);
    setSubtitles([]);
    setServerAudioTracks([]);
    serverAudioTracksRef.current = [];
    setActiveAudioId(null);
    preferredAudioLanguageRef.current = null;
    setLevels([]);
    setQualityLevel(-1);
    setActiveLevel(-1);
    setAudioTracks([]);
    setAudioTrackIndex(0);
    setHlsSubtitleTracks([]);
    setCaptionKey("off");
    setCaptionQuery("");
    setPlaying(false);
    setEnded(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setMutedByAutoplay(false);
    setOpenMenu(null);
    setHoverTime(null);
    audioChosenRef.current = false;
    if (endpointChanged) {
      audioOptionsGenerationRef.current += 1;
      audioOptionsInFlightRef.current = false;
      audioOptionsLoadedRef.current = false;
      audioOptionsMeowLoadedRef.current = false;
      audioOptionsMeowRefreshRef.current = false;
      setAudioOptions([]);
      setAudioOptionsLoaded(false);
      setAudioOptionsLoading(false);
      setAudioOptionsSearchingMore(false);
      setAudioRequest(null);
      setSelectedAudio(null);
      pendingAudioSwitchRef.current = false;
      setSwitchingAudio(null);
      setAudioQuery("");
    }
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
          audio: requestedAudio?.id,
          source: activeSourceId,
        });

        if (cancelled) return;

        setProvider(data.provider);
        setProviderId(data.providerId || null);
        let detectedMaxHeight = Number(data.maxHeight) || 0;
        if (!detectedMaxHeight && data.masterPlaylist) {
          for (const match of Array.from(
            data.masterPlaylist.matchAll(/RESOLUTION=\d+x(\d+)/g)
          )) {
            const height = Number(match[1]);
            if (Number.isFinite(height) && height > detectedMaxHeight) {
              detectedMaxHeight = height;
            }
          }
        }
        setStreamMaxHeight(detectedMaxHeight > 0 ? detectedMaxHeight : null);
        setSubtitles(data.subtitles || []);
        const incomingServerTracks = data.audioTracks || [];
        serverAudioTracksRef.current = incomingServerTracks;
        setServerAudioTracks(incomingServerTracks);
        setActiveAudioId(data.activeAudioId || null);
        preferredAudioLanguageRef.current =
          data.preferredAudioLanguage || requestedAudio?.language || null;

        if (requestedAudio) {
          setSelectedAudio(requestedAudio);
        } else if (data.activeAudioId && incomingServerTracks.length === 1) {
          const track = incomingServerTracks[0];
          setSelectedAudio({
            id: data.activeAudioId,
            label: track.label,
            language: normalizeLang(track.language || track.label),
            provider: data.provider,
            providerId: data.providerId || data.provider.toLowerCase(),
            kind: data.activeAudioId.includes(":hls:") ? "hls" : "stream",
          });
        } else if (!endpointChanged && !data.activeAudioId) {
          setSelectedAudio(null);
        }
        video!.pause();
        video!.removeAttribute("src");
        video!.load();
        video!.playbackRate = rateRef.current;

        const markReady = () => {
          if (!cancelled) {
            setLoading(false);
            // The previous stream can still emit its own ready event while
            // we are prefetching a cross-provider audio/source switch. Keep
            // the switching indicator up until the replacement is ready.
            if (!pendingAudioSwitchRef.current) setSwitchingAudio(null);
            if (!pendingSourceSwitchRef.current) setSwitchingSource(null);
          }
        };

        const attemptPlay = () => {
          if (cancelled || didAutoPlay) return;
          didAutoPlay = true;
          if (!shouldAutoPlay) return;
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
            startFragPrefetch: true,
            abrEwmaDefaultEstimate: 8_000_000,
            abrBandWidthFactor: 0.8,
            abrBandWidthUpFactor: 0.5,
          });
          hlsRef.current = hls;

          const pickPreferredAudio = () => {
            if (!hls || audioChosenRef.current) return;
            const tracks = hls.audioTracks || [];
            if (tracks.length === 0) return;
            const preferred = preferredAudioLanguageRef.current;
            const preferredNorm = normalizeLang(preferred || "");
            let preferredIndex = -1;
            if (preferredNorm) {
              preferredIndex = tracks.findIndex((track) => {
                const trackLang = normalizeLang(track.lang || "");
                const trackName = normalizeLang(track.name || "");
                return (
                  (trackLang && trackLang === preferredNorm) ||
                  (trackName && trackName === preferredNorm)
                );
              });
            }
            if (preferredIndex < 0) {
              preferredIndex = tracks.findIndex(
                (track) =>
                  /^(en|eng)$/i.test(track.lang || "") ||
                  /english/i.test(track.name || "")
              );
            }
            const targetIndex = preferredIndex >= 0 ? preferredIndex : 0;
            audioChosenRef.current = true;
            if (hls.audioTrack !== targetIndex) hls.audioTrack = targetIndex;
            setAudioTrackIndex(targetIndex);
            if (!requestedAudio) {
              const track = tracks[targetIndex];
              const label =
                track.name || track.lang || `Audio ${targetIndex + 1}`;
              const language = normalizeLang(track.lang || track.name || "");
              const pid = data.providerId || data.provider.toLowerCase();
              setSelectedAudio({
                id: `${pid}:hls:${language || slugifyLang(label)}`,
                label,
                language,
                provider: data.provider,
                providerId: pid,
                kind: "hls",
              });
            }
          };

          const syncAudioTracks = () => {
            if (!hls) return;
            const tracks = hls.audioTracks || [];
            const mapped = tracks.map((track, index) => ({
              label: track.name || track.lang || `Audio ${index + 1}`,
              lang: track.lang || "",
            }));
            setAudioTracks(
              mapped.length > 0
                ? mapped
                : serverAudioTracksRef.current.map((track) => ({
                    label: track.label,
                    lang: track.language,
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
            const hlsLevels = hls.levels || [];
            const levelList: LevelOption[] = hlsLevels.map((level, index) => {
              const height = level.height || 0;
              const bitrate = level.bitrate || 0;
              return {
                index,
                height,
                bitrate,
                label: height
                  ? formatQualityLabel(height)
                  : bitrate
                    ? `${Math.round(bitrate / 1000)} kbps`
                    : `Level ${index + 1}`,
              };
            });
            // Start on the highest variant that exists (1080p/4K/8K+),
            // then let ABR keep adapting from there.
            let highestIndex = -1;
            let highestHeight = -1;
            let highestBitrate = -1;
            hlsLevels.forEach((level, index) => {
              const height = level.height || 0;
              const bitrate = level.bitrate || 0;
              if (
                height > highestHeight ||
                (height === highestHeight && bitrate > highestBitrate)
              ) {
                highestHeight = height;
                highestBitrate = bitrate;
                highestIndex = index;
              }
            });
            setLevels(levelList);
            if (highestIndex >= 0) {
              hls.startLevel = highestIndex;
              setActiveLevel(highestIndex);
            } else {
              setActiveLevel(hls.currentLevel >= 0 ? hls.currentLevel : 0);
            }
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
            setError({ kind: "playback", message: PLAYBACK_ERROR_MESSAGE });
            setLoading(false);
            setBuffering(false);
            pendingAudioSwitchRef.current = false;
            setSwitchingAudio(null);
            pendingSourceSwitchRef.current = false;
            setSwitchingSource(null);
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
          let nextError: PlayerErrorState;
          if (streamError instanceof StreamRequestError) {
            if (streamError.code === "unavailable") {
              nextError = {
                kind: "unavailable",
                message: streamError.message,
                providers: streamError.providers,
              };
            } else if (streamError.code === "network") {
              nextError = { kind: "network", message: streamError.message };
            } else {
              nextError = { kind: "error", message: streamError.message };
            }
          } else {
            nextError = {
              kind: "playback",
              message:
                streamError instanceof Error && streamError.message
                  ? streamError.message
                  : "This browser couldn't play this stream.",
            };
          }
          setError(nextError);
          setLoading(false);
          setBuffering(false);
          pendingAudioSwitchRef.current = false;
          setSwitchingAudio(null);
          pendingSourceSwitchRef.current = false;
          setSwitchingSource(null);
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
  }, [started, sourceEndpoint, retryNonce, reloadNonce, startsMuted, activeSourceId]);

  /* ----------------------------- audio options ------------------------- */

  const loadAudioOptions = useCallback(async () => {
    if (!started || audioOptionsInFlightRef.current) return;
    if (audioOptionsLoadedRef.current && audioOptionsMeowLoadedRef.current)
      return;
    const generation = audioOptionsGenerationRef.current;
    const isCurrent = () => generation === audioOptionsGenerationRef.current;
    audioOptionsInFlightRef.current = true;
    const needsMeow = !audioOptionsMeowLoadedRef.current;
    setAudioOptionsLoading(true);
    setAudioOptionsSearchingMore(needsMeow);
    try {
      const mergeOptions = (incoming: AudioOption[]) => {
        if (incoming.length === 0 || !isCurrent()) return;
        setAudioOptions((previous) => {
          const map = new Map(previous.map((option) => [option.id, option]));
          for (const option of incoming) map.set(option.id, option);
          return Array.from(map.values());
        });
      };
      const fastPromise = fetchAudioOptions(sourceEndpoint, {
        exclude: ["meowtv"],
      })
        .then((result) => {
          mergeOptions(result.options);
          if (isCurrent()) setAudioOptionsLoading(false);
        })
        .catch(() => {
          if (isCurrent()) setAudioOptionsLoading(false);
        });
      const loadMeow = async (refresh: boolean) => {
        const result = await fetchAudioOptions(sourceEndpoint, {
          only: "meowtv",
          refresh,
        });
        mergeOptions(result.options);
        return result;
      };
      const meowPromise = needsMeow
        ? (async () => {
            try {
              let result = await loadMeow(audioOptionsMeowRefreshRef.current);
              if (!isCurrent()) return;
              // A partial answer means one MeowTV server timed out; retry
              // once while the menu is still open so its language appears
              // without reopening the player.
              if (!result.complete) {
                await new Promise((resolve) => setTimeout(resolve, 500));
                if (!isCurrent()) return;
                result = await loadMeow(true);
                if (!isCurrent()) return;
              }
              if (result.complete) {
                audioOptionsMeowLoadedRef.current = true;
                audioOptionsMeowRefreshRef.current = false;
              } else {
                // Retry on the next menu open, bypassing the short-lived
                // partial-result server cache.
                audioOptionsMeowRefreshRef.current = true;
              }
            } catch {
              if (isCurrent()) audioOptionsMeowRefreshRef.current = true;
            }
          })()
        : Promise.resolve();
      await Promise.all([fastPromise, meowPromise]);
    } catch {
      // Discovery is best-effort; current tracks remain usable.
    } finally {
      if (isCurrent()) {
        audioOptionsLoadedRef.current = true;
        setAudioOptionsLoaded(true);
        setAudioOptionsLoading(false);
        setAudioOptionsSearchingMore(false);
        audioOptionsInFlightRef.current = false;
      }
    }
  }, [started, sourceEndpoint]);

  useEffect(() => {
    if (!started) return;
    if (openMenu === "audio" || openMenu === "more") {
      void loadAudioOptions();
    }
  }, [openMenu, started, loadAudioOptions]);

  useEffect(() => {
    if (!audioOptions.length) return;
    if (selectedAudio) {
      const match = audioOptions.find(
        (option) => option.id === selectedAudio.id
      );
      if (
        match &&
        (match.label !== selectedAudio.label ||
          match.language !== selectedAudio.language ||
          match.provider !== selectedAudio.provider)
      ) {
        setSelectedAudio(match);
      }
      return;
    }
    if (activeAudioId) {
      const match = audioOptions.find((option) => option.id === activeAudioId);
      if (match) setSelectedAudio(match);
    }
  }, [audioOptions, selectedAudio, activeAudioId]);

  /* ----------------------------- source options ------------------------ */

  const loadSources = useCallback(
    async (refresh = false) => {
      if (!started || sourcesLoadingRef.current) return;
      sourcesLoadingRef.current = true;
      const generation = sourcesRequestGenerationRef.current;
      const isCurrent = () =>
        generation === sourcesRequestGenerationRef.current;
      setSourcesLoading(true);
      setSourcesError(false);
      try {
        const result = await fetchSourceOptions(sourceEndpoint, { refresh });
        if (!isCurrent()) return;
        setSourceOptions(result.options);
        setSourcesLoaded(true);
      } catch {
        if (!isCurrent()) return;
        setSourcesError(true);
        setSourcesLoaded(true);
      } finally {
        if (isCurrent()) {
          sourcesLoadingRef.current = false;
          setSourcesLoading(false);
        }
      }
    },
    [started, sourceEndpoint]
  );

  useEffect(() => {
    if (!started || openMenu !== "quality") return;
    if (sourcesLoaded || sourcesLoadingRef.current) return;
    void loadSources();
  }, [openMenu, started, sourcesLoaded, loadSources]);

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
    async (option: AudioOption) => {
      setOpenMenu(null);
      if (switchingAudio) return;
      const currentPid = providerId || (provider ? provider.toLowerCase() : "");
      const wanted = normalizeLang(option.language || option.label);

      if (selectedAudio?.id === option.id) {
        showToast(`Audio: ${option.label}`);
        return;
      }

      const hls = hlsRef.current;
      if (option.kind === "hls" && option.providerId === currentPid && hls) {
        const tracks = hls.audioTracks || [];
        const index = tracks.findIndex((track) => {
          const trackLang = normalizeLang(track.lang || "");
          const trackName = normalizeLang(track.name || "");
          return (
            (trackLang && trackLang === wanted) ||
            (trackName && trackName === wanted)
          );
        });
        if (index >= 0) {
          audioChosenRef.current = true;
          if (hls.audioTrack !== index) hls.audioTrack = index;
          setAudioTrackIndex(index);
          setSelectedAudio(option);
          setAudioRequest(option);
          showToast(`Audio: ${option.label}`);
          return;
        }
      }

      if (activeAudioId === option.id && option.providerId === currentPid) {
        setSelectedAudio(option);
        showToast(`Audio: ${option.label}`);
        return;
      }

      const video = videoRef.current;
      resumePositionRef.current =
        video && video.currentTime > 0
          ? video.currentTime
          : resumePositionRef.current;
      const wasPlaying = video ? !video.paused : resumePlayRef.current;
      resumePlayRef.current = wasPlaying;
      pendingAudioSwitchRef.current = true;
      setSwitchingAudio(option);
      if (video && !video.paused) video.pause();
      try {
        await fetchStream(sourceEndpoint, { audio: option.id });
      } catch {
        pendingAudioSwitchRef.current = false;
        setSwitchingAudio(null);
        showToast(`Could not load ${option.label} audio`);
        if (video && wasPlaying) video.play().catch(() => undefined);
        return;
      }
      setAudioRequest(option);
      setSelectedAudio(option);
      setReloadNonce((nonce) => nonce + 1);
    },
    [
      provider,
      providerId,
      selectedAudio,
      activeAudioId,
      switchingAudio,
      sourceEndpoint,
      showToast,
    ]
  );

  const chooseSource = useCallback(
    async (option: SourceOption) => {
      setOpenMenu(null);
      if (!option.available) return;
      if (switchingSource || switchingAudio) return;
      const currentSource = (providerId || activeSourceId || "").toLowerCase();
      if (option.id.toLowerCase() === currentSource) {
        showToast(`Source: ${option.label}`);
        return;
      }
      const video = videoRef.current;
      resumePositionRef.current =
        video && video.currentTime > 0
          ? video.currentTime
          : resumePositionRef.current;
      const wasPlaying = video ? !video.paused : resumePlayRef.current;
      resumePlayRef.current = wasPlaying;
      pendingSourceSwitchRef.current = true;
      setSwitchingSource(option);
      if (video && !video.paused) video.pause();
      try {
        await fetchStream(sourceEndpoint, { source: option.id });
      } catch {
        pendingSourceSwitchRef.current = false;
        setSwitchingSource(null);
        showToast(`${option.label} didn’t load — try another source`);
        if (video && wasPlaying) video.play().catch(() => undefined);
        return;
      }
      // A new source plays its own default audio.
      setAudioRequest(null);
      setSelectedAudio(null);
      setActiveAudioId(null);
      preferredAudioLanguageRef.current = null;
      audioChosenRef.current = false;
      if (activeSourceId === option.id) {
        setReloadNonce((nonce) => nonce + 1);
      } else {
        setSelectedSource({
          endpoint: sourceEndpoint,
          id: option.id,
          label: option.label,
        });
      }
    },
    [
      activeSourceId,
      providerId,
      sourceEndpoint,
      switchingAudio,
      switchingSource,
      showToast,
    ]
  );

  const buildDownloadUrl = useCallback(
    (height: number) => {
      const base = sourceEndpoint.replace(
        "/api/stream/",
        "/api/stream/download/"
      );
      const [pathname, query] = base.split("?");
      const params = new URLSearchParams(query || "");
      if (height > 0) params.set("quality", String(height));
      const audioId = selectedAudio?.id || activeAudioId;
      if (audioId) params.set("audio", audioId);
      const sourceId = providerId || activeSourceId;
      if (sourceId) params.set("source", sourceId);
      const queryString = params.toString();
      return `${pathname}${queryString ? `?${queryString}` : ""}`;
    },
    [sourceEndpoint, selectedAudio, activeAudioId, providerId, activeSourceId]
  );

  const startDownload = useCallback(
    (height: number, label: string) => {
      const url = buildDownloadUrl(height);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "";
      anchor.rel = "noopener";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setOpenMenu(null);
      showToast(`Download started · ${label}`);
    },
    [buildDownloadUrl, showToast]
  );

  const chooseCaptionFromMenu = useCallback(
    (key: string) => {
      applyCaption(key);
      const option = captionOptions.find((entry) => entry.key === key);
      captionPrefRef.current =
        key === "off"
          ? null
          : normalizeLang(option?.lang || option?.label || "") || null;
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
    [
      applyCaption,
      captionOptions,
      externalSubtitles,
      hlsSubtitleTracks,
      showToast,
    ]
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
    const nextOption = captionOptions.find((entry) => entry.key === nextKey);
    captionPrefRef.current =
      nextKey === "off"
        ? null
        : normalizeLang(nextOption?.lang || nextOption?.label || "") || null;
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
    captionOptions,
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
    const failedSource = providerId || activeSourceId || "";
    if (failedSource) {
      excludedRef.current = Array.from(
        new Set([...excludedRef.current, failedSource])
      );
    }
    if (selectedSource) setSelectedSource(null);
    // Retrying moves to a fresh source, so its default audio applies.
    setAudioRequest(null);
    setSelectedAudio(null);
    setActiveAudioId(null);
    preferredAudioLanguageRef.current = null;
    audioChosenRef.current = false;
    setRetryNonce((nonce) => nonce + 1);
  }, [providerId, activeSourceId, selectedSource]);

  const toggleMenu = useCallback((menu: Exclude<MenuId, null>) => {
    setOpenMenu((previous) => (previous === menu ? null : menu));
    setControlsVisible(true);
  }, []);

  /* ------------------------------ keyboard ----------------------------- */

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (subtitleDialogOpen) return;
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

  const activeLevelLabel = levels.find(
    (level) => level.index === activeLevel && level.height > 0
  )?.label;
  const selectedLevelLabel =
    qualityLevel >= 0
      ? levels.find((level) => level.index === qualityLevel)?.label
      : undefined;
  const qualityLabel = selectedLevelLabel || activeLevelLabel || "Auto";
  const qualityAriaLabel =
    qualityLevel >= 0
      ? qualityLabel
      : activeLevelLabel
        ? `Auto · ${activeLevelLabel}`
        : "Auto";
  const bestLevelHeight = levels.reduce(
    (max, level) => Math.max(max, level.height || 0),
    0
  );
  const displayedMaxHeight = bestLevelHeight || streamMaxHeight || 0;
  const captionsAvailable =
    hlsSubtitleTracks.length > 0 || externalSubtitles.length > 0;

  const currentProviderId =
    providerId || (provider ? provider.toLowerCase() : "");
  const currentHlsTrack = audioTracks[audioTrackIndex];
  const currentAudioLabel =
    selectedAudio?.label ||
    currentHlsTrack?.label ||
    serverAudioTracks[0]?.label ||
    "Audio";
  const currentAudioLang =
    selectedAudio?.language ||
    currentHlsTrack?.lang ||
    serverAudioTracks[0]?.language ||
    "";
  const currentAudioCode =
    normalizeLang(currentAudioLang || currentAudioLabel)
      .slice(0, 2)
      .toUpperCase() || "AUDIO";

  const menuAudioOptions: AudioOption[] = [];
  const audioSeen = new Set<string>();
  const addAudioOption = (option: AudioOption) => {
    if (!option.id || audioSeen.has(option.id)) return;
    audioSeen.add(option.id);
    menuAudioOptions.push(option);
  };
  for (const option of audioOptions) addAudioOption(option);
  if (selectedAudio) addAudioOption(selectedAudio);
  if (audioTracks.length > 1) {
    audioTracks.forEach((track) => {
      const language = normalizeLang(track.lang || track.label);
      addAudioOption({
        id: `${currentProviderId || "current"}:hls:${
          language || slugifyLang(track.label)
        }`,
        label: track.label,
        language,
        provider: provider || "Current",
        providerId: currentProviderId || "current",
        kind: "hls",
      });
    });
  } else if (!selectedAudio && audioTracks.length === 1) {
    const track = audioTracks[0];
    const language = normalizeLang(track.lang || track.label);
    addAudioOption({
      id: `${currentProviderId || "current"}:hls:${
        language || slugifyLang(track.label)
      }`,
      label: track.label,
      language,
      provider: provider || "Current",
      providerId: currentProviderId || "current",
      kind: "hls",
    });
  }
  const sortedAudioOptions = [...menuAudioOptions].sort(
    (a, b) =>
      a.label.localeCompare(b.label) || a.provider.localeCompare(b.provider)
  );
  const audioQueryNorm = audioQuery.trim().toLowerCase();
  const filteredAudioOptions = audioQueryNorm
    ? sortedAudioOptions.filter(
        (option) =>
          option.label.toLowerCase().includes(audioQueryNorm) ||
          option.language.toLowerCase().includes(audioQueryNorm) ||
          normalizeLang(option.language).includes(audioQueryNorm) ||
          option.provider.toLowerCase().includes(audioQueryNorm)
      )
    : sortedAudioOptions;
  const isAudioActive = (option: AudioOption) => {
    if (selectedAudio) return selectedAudio.id === option.id;
    return activeAudioId === option.id;
  };

  const currentSourceId = (providerId || activeSourceId || "").toLowerCase();
  const sourceRows: SourceOption[] = [];
  const sourceSeen = new Set<string>();
  const addSourceRow = (option: SourceOption) => {
    const id = option.id.toLowerCase();
    if (!id || sourceSeen.has(id)) return;
    sourceSeen.add(id);
    sourceRows.push({ ...option, id });
  };
  // The source currently playing is always valid, even if a background probe
  // failed transiently for it. Put it first so discovery can never mark the
  // stream the viewer is watching as offline.
  const discoveredCurrent = sourceOptions.find(
    (option) => option.id.toLowerCase() === currentSourceId
  );
  if (currentSourceId && (provider || activeSourceId)) {
    addSourceRow({
      id: currentSourceId,
      label:
        activeSourceLabel ||
        provider ||
        discoveredCurrent?.label ||
        currentSourceId,
      available: true,
      maxHeight: streamMaxHeight ?? discoveredCurrent?.maxHeight,
      streamType: discoveredCurrent?.streamType,
    });
  }
  for (const option of sourceOptions) addSourceRow(option);

  const downloadHeights = new Set<number>();
  levels.forEach((level) => {
    if (level.height > 0) downloadHeights.add(level.height);
  });
  if (downloadHeights.size === 0 && streamMaxHeight && streamMaxHeight > 0) {
    downloadHeights.add(streamMaxHeight);
  }
  const downloadQualities = Array.from(downloadHeights)
    .sort((a, b) => b - a)
    .map((height) => ({
      height,
      label: formatQualityLabel(height) || `${height}p`,
    }));
  if (downloadQualities.length === 0) {
    downloadQualities.push({ height: 0, label: "Best available" });
  }

  const errorHeadline =
    error?.kind === "unavailable"
      ? "Missing reel"
      : error?.kind === "network"
        ? "No signal"
        : error?.kind === "error"
          ? "Projection hiccup"
          : "Reel jammed";
  const errorEyebrow =
    error?.kind === "unavailable"
      ? "Stream unavailable"
      : error?.kind === "network"
        ? "Connection dropped"
        : error?.kind === "error"
          ? "Something went wrong"
          : "Playback stopped";
  const errorBody =
    error?.kind === "unavailable"
      ? "We checked every source in the chain and none had a playable copy. Try again, or browse what’s new."
      : error?.message || PLAYBACK_ERROR_MESSAGE;
  const errorPrimaryLabel =
    error?.kind === "unavailable"
      ? "Check again"
      : error?.kind === "playback" && (providerId || activeSourceId)
        ? "Try another source"
        : "Try again";
  const errorBrowseHref = sourceEndpoint.includes("/api/stream/tv/")
    ? "/shows"
    : "/movies";
  const subtitleLift =
    controlsVisible || openMenu !== null || subtitleDialogOpen ? "5.5rem" : "0px";

  const ctrlButton =
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] max-[359px]:w-7 sm:h-9 sm:w-9";
  const ctrlTextButton =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-[2px] px-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] max-[359px]:px-1 sm:h-9 sm:text-xs";
  // Menus float over the video on desktop; on narrow screens they drop
  // below the film frame so a short 16:9 player never clips them.
  const panelClass =
    "hide-scrollbar absolute left-2 right-2 top-[calc(100%+8px)] z-40 max-h-[min(55vh,340px)] overflow-y-auto overscroll-contain rounded-[2px] border-2 border-white bg-[#0a0a0a] py-1 text-white shadow-[4px_4px_0_0_rgba(0,0,0,0.65)] sm:left-auto sm:right-3 sm:top-auto sm:bottom-[92px] sm:w-64";
  const menuHeader =
    "px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50";
  const menuItem = (selected: boolean) =>
    `flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:bg-white/15 ${
      selected ? "bg-white/5 text-white" : "text-white/85"
    }`;
  const showBottomControls = started && !error;
  const showCenterPlay =
    started &&
    !error &&
    !loading &&
    !buffering &&
    !switchingAudio &&
    !switchingSource &&
    !playing;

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
                setError({ kind: "playback", message: PLAYBACK_ERROR_MESSAGE });
                setLoading(false);
                setBuffering(false);
                pendingSourceSwitchRef.current = false;
                setSwitchingSource(null);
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

          {/* Custom subtitle overlay: same style controls as the dialog preview */}
          {subtitleText && captionKey !== "off" && !error && (
            <div
              className="kinema-subtitle-layer"
              style={
                subtitleStyleToCssVars(activeSubtitleStyle, {
                  lift: subtitleLift,
                }) as React.CSSProperties
              }
              aria-hidden="true"
            >
              <div className="kinema-subtitle-box">{subtitleText}</div>
            </div>
          )}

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
          {(loading || buffering || switchingAudio || switchingSource) && !error && (
            <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/35">
              <div className="player-spinner" aria-hidden="true" />
              <span className="rounded-[2px] border-2 border-white/25 bg-black/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
                {switchingSource
                  ? `Switching to ${switchingSource.label}…`
                  : switchingAudio
                    ? `Switching to ${switchingAudio.label} audio…`
                    : loading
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

          {/* Unavailable / error: a designed intermission, never a log dump */}
          {error && (
            <div
              role="alert"
              aria-labelledby="player-error-title"
              className="absolute inset-0 z-40 flex flex-col overflow-y-auto bg-[#0a0a0a]"
            >
              <div className="player-rail shrink-0" aria-hidden="true" />
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-3 py-3 text-center sm:gap-3 sm:px-6 sm:py-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border-2 border-white/35 text-white sm:h-12 sm:w-12">
                  <ReelOffIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                </span>
                <div className="space-y-1">
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-white/45 sm:text-[10px]">
                    {errorEyebrow}
                  </p>
                  <p
                    id="player-error-title"
                    className="font-display text-base uppercase leading-none tracking-[0.02em] text-white sm:text-2xl"
                  >
                    {errorHeadline}
                  </p>
                </div>
                <p className="mx-auto max-w-[46ch] text-[11px] leading-snug text-white/70 sm:text-sm sm:leading-relaxed">
                  {errorBody}
                </p>
                {error.kind === "unavailable" &&
                  error.providers &&
                  error.providers.length > 0 && (
                    <div className="hidden max-w-full flex-wrap items-center justify-center gap-1.5 sm:flex">
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">
                        Checked
                      </span>
                      {error.providers.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-white/20 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white/65"
                        >
                          <span
                            className="h-1 w-1 rounded-[1px] bg-white/40"
                            aria-hidden="true"
                          />
                          {name}
                        </span>
                      ))}
                    </div>
                  )}
                <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                  <button
                    type="button"
                    onClick={retry}
                    className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border-2 border-accent bg-accent px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-on-accent transition-colors hover:border-accent-strong hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] sm:px-4 sm:py-2 sm:text-xs"
                  >
                    <ReplayIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    {errorPrimaryLabel}
                  </button>
                  <Link
                    href={errorBrowseHref}
                    className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border-2 border-white/35 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/85 transition-colors hover:border-white hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] sm:px-4 sm:py-2 sm:text-xs"
                  >
                    Browse latest
                    <ChevronRightIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </Link>
                </div>
              </div>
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
                    {/* Quality + sources */}
                    {provider && (
                      <div className="relative">
                        <button
                          type="button"
                          data-menu-trigger
                          onClick={() => toggleMenu("quality")}
                          aria-haspopup="menu"
                          aria-expanded={openMenu === "quality"}
                          aria-label={`Video quality: ${qualityAriaLabel}`}
                          title="Quality and sources"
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
                          ref={captionsButtonRef}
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
                    <div className="relative hidden sm:block">
                      <button
                        type="button"
                        data-menu-trigger
                        onClick={() => toggleMenu("audio")}
                        aria-haspopup="menu"
                        aria-expanded={openMenu === "audio"}
                        aria-label={`Audio track: ${currentAudioLabel}`}
                        title="Audio track"
                        className={ctrlTextButton}
                      >
                        {currentAudioCode}
                      </button>
                    </div>

                    {/* Download (desktop / tablet) */}
                    <button
                      type="button"
                      data-menu-trigger
                      onClick={() => toggleMenu("download")}
                      aria-haspopup="menu"
                      aria-expanded={openMenu === "download"}
                      aria-label="Download video"
                      title="Download for offline viewing"
                      className={`${ctrlButton} hidden sm:inline-flex`}
                    >
                      <DownloadIcon className="h-5 w-5" />
                    </button>

                    {/* More (mobile): speed, audio, download, PiP */}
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
          {openMenu === "quality" && provider && (
            <div
              data-player-menu
              role="menu"
              aria-label="Video quality and sources"
              className={panelClass}
            >
              <div className={menuHeader}>Quality</div>
              {levels.length > 1 ? (
                <>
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
                </>
              ) : (
                <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-white/75">
                  <span>Best available</span>
                  {displayedMaxHeight > 0 && (
                    <span className="rounded-[2px] border border-white/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white/60">
                      {formatQualityLabel(displayedMaxHeight)}
                    </span>
                  )}
                </div>
              )}

              <div className={`${menuHeader} border-t-2 border-white/10`}>
                Sources
              </div>
              {sourcesLoading && (
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/45">
                  Checking sources…
                </div>
              )}
              {sourcesError && !sourcesLoading && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void loadSources(true)}
                  className={`${menuItem(false)} text-xs text-white/60`}
                >
                  <span>Couldn’t check every source</span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#60a5fa]">
                    Retry
                  </span>
                </button>
              )}
              {sourceRows.map((option) => {
                const selected =
                  option.id.toLowerCase() === currentSourceId;
                const disabled = !option.available || Boolean(switchingSource);
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => void chooseSource(option)}
                    className={`${menuItem(selected)} ${
                      disabled
                        ? "cursor-not-allowed opacity-45 hover:bg-transparent"
                        : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-[1px] border ${
                          option.available
                            ? selected
                              ? "border-accent bg-accent"
                              : "border-white/40"
                            : "border-white/20"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{option.label}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {option.available && option.maxHeight ? (
                        <span className="rounded-[2px] border border-white/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white/60">
                          {formatQualityLabel(option.maxHeight) ||
                            `${option.maxHeight}p`}
                        </span>
                      ) : !option.available ? (
                        <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-white/40">
                          Offline
                        </span>
                      ) : null}
                      {selected && (
                        <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                      )}
                    </span>
                  </button>
                );
              })}
              {!sourcesLoading &&
                !sourcesError &&
                sourcesLoaded &&
                sourceRows.length <= 1 && (
                  <div className="px-3 pb-2 pt-1 text-[11px] leading-relaxed text-white/45">
                    No other sources came back for this title.
                  </div>
                )}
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
              <div className="sticky top-0 z-10 bg-[#0a0a0a]">
                <div className={menuHeader}>
                  Subtitles · {captionOptions.length} languages
                </div>
                {captionOptions.length > 8 && (
                  <div className="px-2 pb-2">
                    <input
                      type="search"
                      value={captionQuery}
                      onChange={(event) => setCaptionQuery(event.target.value)}
                      placeholder="Search languages…"
                      aria-label="Search subtitle languages"
                      className="w-full rounded-[2px] border-2 border-white/20 bg-black px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/60 focus:outline-none"
                    />
                  </div>
                )}
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  setSubtitleDialogOpen(true);
                  setControlsVisible(true);
                }}
                className={`${menuItem(false)} border-b-2 border-white/10`}
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-[2px] border-2 border-white/40 text-[10px] font-bold leading-none text-white/85"
                    style={{ fontFamily: "Georgia, serif" }}
                  >
                    Aa
                  </span>
                  Subtitle style
                </span>
                <span className="flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] text-white/45">
                  Customize
                  <ChevronRightIcon className="h-4 w-4" />
                </span>
              </button>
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
              {filteredCaptionOptions.length === 0 && (
                <div className="px-3 py-3 text-xs text-white/50">
                  No matching languages.
                </div>
              )}
              {filteredCaptionOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="menuitemradio"
                  aria-checked={captionKey === option.key}
                  onClick={() => chooseCaptionFromMenu(option.key)}
                  className={menuItem(captionKey === option.key)}
                >
                  <span className="min-w-0 truncate">{option.label}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {option.lang && (
                      <span className="text-[10px] uppercase tracking-wide text-white/45">
                        {option.lang}
                      </span>
                    )}
                    {captionKey === option.key && (
                      <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                    )}
                  </span>
                </button>
              ))}
            </div>
          )}

          {openMenu === "audio" && (
            <div
              data-player-menu
              role="menu"
              aria-label="Audio track"
              className={panelClass}
            >
              <div className="sticky top-0 z-10 bg-[#0a0a0a]">
                <div className={menuHeader}>Audio · {currentAudioLabel}</div>
                {sortedAudioOptions.length > 8 && (
                  <div className="px-2 pb-2">
                    <input
                      type="search"
                      value={audioQuery}
                      onChange={(event) => setAudioQuery(event.target.value)}
                      placeholder="Search audio languages…"
                      aria-label="Search audio languages"
                      className="w-full rounded-[2px] border-2 border-white/20 bg-black px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/60 focus:outline-none"
                    />
                  </div>
                )}
                {audioOptionsLoading && (
                  <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">
                    Searching all sources…
                  </div>
                )}
                {!audioOptionsLoading && audioOptionsSearchingMore && (
                  <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">
                    Searching more sources…
                  </div>
                )}
              </div>
              {filteredAudioOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isAudioActive(option)}
                  onClick={() => void chooseAudio(option)}
                  className={menuItem(isAudioActive(option))}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{option.label}</span>
                    <span className="block text-[10px] uppercase tracking-[0.08em] text-white/40">
                      {option.provider}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {option.language && (
                      <span className="text-[10px] uppercase tracking-wide text-white/45">
                        {option.language}
                      </span>
                    )}
                    {isAudioActive(option) && (
                      <CheckIcon className="h-4 w-4 text-[#60a5fa]" />
                    )}
                  </span>
                </button>
              ))}
              {filteredAudioOptions.length === 0 && !audioOptionsLoading && (
                <div className="px-3 py-3 text-xs text-white/50">
                  No matching audio languages.
                </div>
              )}
              {!audioOptionsLoading &&
                !audioOptionsSearchingMore &&
                audioOptionsLoaded &&
                sortedAudioOptions.length <= 1 && (
                  <div className="px-3 py-3 text-xs leading-relaxed text-white/50">
                    Only one audio track was found for this title.
                  </div>
                )}
            </div>
          )}

          {openMenu === "download" && (
            <div
              data-player-menu
              role="menu"
              aria-label="Download video"
              className={panelClass}
            >
              <div className={menuHeader}>Download</div>
              <div className="px-3 pb-2 text-[11px] leading-relaxed text-white/55">
                MP4 file for offline viewing.
                <br />
                Audio:{" "}
                <span className="text-white/85">{currentAudioLabel}</span>
              </div>
              {downloadQualities.map((quality) => (
                <button
                  key={quality.height}
                  type="button"
                  role="menuitem"
                  onClick={() => startDownload(quality.height, quality.label)}
                  className={menuItem(false)}
                >
                  <span>{quality.label}</span>
                  <DownloadIcon className="h-4 w-4 text-white/55" />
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
              <div className={menuHeader}>Audio</div>
              <button
                type="button"
                role="menuitem"
                onClick={() => setOpenMenu("audio")}
                className={menuItem(false)}
              >
                <span className="min-w-0 truncate">{currentAudioLabel}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[10px] uppercase tracking-wide text-white/50">
                  {currentAudioCode}
                  <ChevronRightIcon className="h-4 w-4" />
                </span>
              </button>
              <div className={menuHeader}>Offline</div>
              <button
                type="button"
                role="menuitem"
                onClick={() => setOpenMenu("download")}
                className={menuItem(false)}
              >
                <span>Download video</span>
                <span className="flex shrink-0 items-center gap-2 text-[10px] uppercase tracking-wide text-white/50">
                  MP4
                  <ChevronRightIcon className="h-4 w-4" />
                </span>
              </button>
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

      <SubtitleAppearanceDialog
        open={subtitleDialogOpen}
        style={activeSubtitleStyle}
        onChange={(next) => setSubtitleStyle(next)}
        onReset={() => setSubtitleStyle({ ...DEFAULT_SUBTITLE_STYLE })}
        onClose={() => {
          setSubtitleDialogOpen(false);
          requestAnimationFrame(() => captionsButtonRef.current?.focus());
        }}
      />
    </div>
  );
}
