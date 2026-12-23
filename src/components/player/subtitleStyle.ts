export type SubtitleFontId = "poppins" | "system" | "serif" | "mono";

export interface SubtitleStyle {
  /** Text size as a percentage of the base cue scale (70–200). */
  size: number;
  font: SubtitleFontId;
  color: string;
  background: string;
  /** 0–1 opacity applied to the background colour. */
  backgroundOpacity: number;
  weight: number;
  shadow: boolean;
  lineHeight: number;
  /** Distance from the bottom of the player, in percent of player height. */
  position: number;
}

export const SUBTITLE_STYLE_STORAGE_KEY = "kinema:subtitle-style:v1";

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  size: 100,
  font: "poppins",
  color: "#ffffff",
  background: "#0a0a0a",
  backgroundOpacity: 0.78,
  weight: 600,
  shadow: true,
  lineHeight: 1.35,
  position: 8,
};

export const SUBTITLE_FONTS: Array<{
  id: SubtitleFontId;
  label: string;
  family: string;
}> = [
  {
    id: "poppins",
    label: "Poppins",
    family: "'Poppins', system-ui, sans-serif",
  },
  {
    id: "system",
    label: "System",
    family: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  {
    id: "serif",
    label: "Serif",
    family: "Georgia, 'Times New Roman', serif",
  },
  {
    id: "mono",
    label: "Mono",
    family: "ui-monospace, SFMono-Regular, Menlo, monospace",
  },
];

export const SUBTITLE_TEXT_SWATCHES = [
  { label: "White", value: "#ffffff" },
  { label: "Warm", value: "#f5e6c8" },
  { label: "Yellow", value: "#ffe066" },
  { label: "Cyan", value: "#a5f3fc" },
  { label: "Green", value: "#bbf7d0" },
];

export const SUBTITLE_BACKGROUND_SWATCHES = [
  { label: "Film black", value: "#0a0a0a" },
  { label: "Charcoal", value: "#1f1f1f" },
  { label: "Ink blue", value: "#0f172a" },
  { label: "Plum", value: "#2a1028" },
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function finiteNumber(value: unknown, fallback: number) {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sanitizeColor(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return fallback;
}

export function sanitizeSubtitleStyle(input: unknown): SubtitleStyle {
  const raw =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const font = SUBTITLE_FONTS.some((entry) => entry.id === raw.font)
    ? (raw.font as SubtitleFontId)
    : DEFAULT_SUBTITLE_STYLE.font;
  const weightOptions = [400, 600, 700];
  const parsedWeight = Math.round(
    finiteNumber(raw.weight, DEFAULT_SUBTITLE_STYLE.weight)
  );
  const weight = weightOptions.includes(parsedWeight)
    ? parsedWeight
    : DEFAULT_SUBTITLE_STYLE.weight;

  return {
    size: clamp(
      Math.round(finiteNumber(raw.size, DEFAULT_SUBTITLE_STYLE.size)),
      70,
      200
    ),
    font,
    color: sanitizeColor(raw.color, DEFAULT_SUBTITLE_STYLE.color),
    background: sanitizeColor(
      raw.background,
      DEFAULT_SUBTITLE_STYLE.background
    ),
    backgroundOpacity: clamp(
      finiteNumber(
        raw.backgroundOpacity,
        DEFAULT_SUBTITLE_STYLE.backgroundOpacity
      ),
      0,
      1
    ),
    weight,
    shadow: typeof raw.shadow === "boolean" ? raw.shadow : true,
    lineHeight: clamp(
      Math.round(
        finiteNumber(raw.lineHeight, DEFAULT_SUBTITLE_STYLE.lineHeight) * 100
      ) / 100,
      1.1,
      1.8
    ),
    position: clamp(
      Math.round(finiteNumber(raw.position, DEFAULT_SUBTITLE_STYLE.position)),
      2,
      40
    ),
  };
}

export function loadSubtitleStyle(): SubtitleStyle {
  if (typeof window === "undefined") return { ...DEFAULT_SUBTITLE_STYLE };
  try {
    const raw = window.localStorage.getItem(SUBTITLE_STYLE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SUBTITLE_STYLE };
    return sanitizeSubtitleStyle(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SUBTITLE_STYLE };
  }
}

export function saveSubtitleStyle(style: SubtitleStyle) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      SUBTITLE_STYLE_STORAGE_KEY,
      JSON.stringify(style)
    );
  } catch {
    // Storage may be unavailable (private mode); the style still applies live.
  }
}

export function hexToRgba(hex: string, opacity: number) {
  const safe = sanitizeColor(hex, "#0a0a0a");
  const r = Number.parseInt(safe.slice(1, 3), 16);
  const g = Number.parseInt(safe.slice(3, 5), 16);
  const b = Number.parseInt(safe.slice(5, 7), 16);
  const alpha = clamp(opacity, 0, 1);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(2))})`;
}

export function subtitleStyleToCssVars(
  style: SubtitleStyle,
  options?: { lift?: string }
): Record<string, string> {
  const font =
    SUBTITLE_FONTS.find((entry) => entry.id === style.font) ??
    SUBTITLE_FONTS[0];
  return {
    "--sub-size": String(style.size / 100),
    "--sub-font": font.family,
    "--sub-color": style.color,
    "--sub-bg": hexToRgba(style.background, style.backgroundOpacity),
    "--sub-weight": String(style.weight),
    "--sub-line-height": String(style.lineHeight),
    "--sub-shadow": style.shadow
      ? "0 1px 3px rgba(0, 0, 0, 0.9), 0 0 12px rgba(0, 0, 0, 0.45)"
      : "none",
    "--sub-bottom": `${style.position}%`,
    "--sub-lift": options?.lift ?? "0px",
  };
}
