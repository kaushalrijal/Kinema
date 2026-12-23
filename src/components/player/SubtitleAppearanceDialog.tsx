"use client";

import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  SUBTITLE_BACKGROUND_SWATCHES,
  SUBTITLE_FONTS,
  SUBTITLE_TEXT_SWATCHES,
  subtitleStyleToCssVars,
  type SubtitleStyle,
} from "./subtitleStyle";

interface SubtitleAppearanceDialogProps {
  open: boolean;
  style: SubtitleStyle;
  onChange: (next: SubtitleStyle) => void;
  onReset: () => void;
  onClose: () => void;
}

const CloseIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
);

const CheckIcon = ({ className = "h-4 w-4" }: { className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7" />
  </svg>
);

function isLightColor(hex: string) {
  const value = hex.replace("#", "");
  if (value.length !== 6) return false;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

const chipBase =
  "rounded-[2px] border-2 px-3 py-2 text-xs font-bold uppercase tracking-[0.1em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a]";
const chipClass = (active: boolean) =>
  `${chipBase} ${
    active
      ? "border-accent bg-accent text-on-accent"
      : "border-white/25 text-white/80 hover:border-white hover:text-white"
  }`;

const sectionLabel =
  "text-[10px] font-bold uppercase tracking-[0.16em] text-white/50";

const fieldLabel =
  "flex items-baseline justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/80";
const fieldValue = "text-[10px] tabular-nums tracking-[0.08em] text-white/50";

/**
 * Subtitle appearance editor. Lives in a portal on the film-black surface so
 * it is never clipped by the 16:9 player, traps focus while open, and shows a
 * live preview using the exact same CSS variables as the real overlay.
 */
export default function SubtitleAppearanceDialog({
  open,
  style,
  onChange,
  onReset,
  onClose,
}: SubtitleAppearanceDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusables = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((element) => element.offsetParent !== null);

    const initial = focusables()[0] ?? dialog;
    initial?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const list = focusables();
      if (list.length === 0) {
        event.preventDefault();
        dialog?.focus({ preventScroll: true });
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !dialog?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = previousOverflow;
      const previous = previousFocusRef.current;
      if (previous && document.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  const portalTarget =
    (document.fullscreenElement as HTMLElement | null) || document.body;
  const cssVars = subtitleStyleToCssVars(style) as React.CSSProperties;
  const opacityPercent = Math.round(style.backgroundOpacity * 100);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="subtitle-appearance-title"
        tabIndex={-1}
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[2px] border-2 border-white bg-[#0a0a0a] text-white shadow-[6px_6px_0_0_rgba(0,0,0,0.65)] outline-none sm:max-h-[90vh]"
      >
        <div className="player-rail shrink-0" aria-hidden="true" />

        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-white/15 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">
              Captions
            </p>
            <h2
              id="subtitle-appearance-title"
              className="font-display text-base uppercase leading-tight tracking-[0.02em] text-white sm:text-lg"
            >
              Subtitle style
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subtitle style"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border-2 border-white/30 text-white transition-colors hover:border-white hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a]"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="hide-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          {/* Live preview on a mini screen */}
          <div
            className="kinema-subtitle-preview relative flex aspect-[16/7] w-full items-center justify-center overflow-hidden rounded-[2px] border-2 border-white/25 bg-[#161616]"
            style={cssVars}
          >
            <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-[2px] border border-white/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white/40">
              Live preview
            </span>
            <div
              className="pointer-events-none absolute inset-x-[6%] flex justify-center"
              style={{ bottom: `${style.position}%` }}
            >
              <span className="kinema-subtitle-box max-w-full">
                {"Some stories are better with the words on.\nHere’s how your subtitles will look."}
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-x-5 gap-y-4 sm:grid-cols-2">
            {/* Size */}
            <div className="space-y-2">
              <label htmlFor="subtitle-size" className={fieldLabel}>
                <span>Size</span>
                <span className={fieldValue}>{style.size}%</span>
              </label>
              <input
                id="subtitle-size"
                type="range"
                min={70}
                max={200}
                step={5}
                value={style.size}
                onChange={(event) =>
                  onChange({ ...style, size: Number(event.target.value) })
                }
                className="kinema-range w-full cursor-pointer"
              />
            </div>

            {/* Position */}
            <div className="space-y-2">
              <label htmlFor="subtitle-position" className={fieldLabel}>
                <span>Position</span>
                <span className={fieldValue}>
                  {style.position}% from bottom
                </span>
              </label>
              <input
                id="subtitle-position"
                type="range"
                min={2}
                max={40}
                step={1}
                value={style.position}
                onChange={(event) =>
                  onChange({ ...style, position: Number(event.target.value) })
                }
                className="kinema-range w-full cursor-pointer"
              />
            </div>

            {/* Font */}
            <div className="space-y-2">
              <p className={sectionLabel}>Font</p>
              <div className="grid grid-cols-2 gap-1.5">
                {SUBTITLE_FONTS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={style.font === font.id}
                    onClick={() => onChange({ ...style, font: font.id })}
                    className={chipClass(style.font === font.id)}
                    style={{ fontFamily: font.family }}
                  >
                    {font.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Weight */}
            <div className="space-y-2">
              <p className={sectionLabel}>Weight</p>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: "Regular", value: 400 },
                  { label: "Semibold", value: 600 },
                  { label: "Bold", value: 700 },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={style.weight === option.value}
                    onClick={() =>
                      onChange({ ...style, weight: option.value })
                    }
                    className={chipClass(style.weight === option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Text color */}
            <div className="space-y-2">
              <p className={sectionLabel}>Text colour</p>
              <div className="flex flex-wrap items-center gap-2">
                {SUBTITLE_TEXT_SWATCHES.map((swatch) => {
                  const selected = style.color === swatch.value;
                  return (
                    <button
                      key={swatch.value}
                      type="button"
                      aria-label={`${swatch.label} text colour`}
                      aria-pressed={selected}
                      title={swatch.label}
                      onClick={() =>
                        onChange({ ...style, color: swatch.value })
                      }
                      className={`flex h-8 w-8 items-center justify-center rounded-[2px] border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] ${
                        selected
                          ? "border-accent ring-2 ring-accent ring-offset-2 ring-offset-[#0a0a0a]"
                          : "border-white/30 hover:border-white"
                      }`}
                      style={{ backgroundColor: swatch.value }}
                    >
                      {selected && (
                        <CheckIcon
                          className={
                            isLightColor(swatch.value)
                              ? "h-4 w-4 text-[#0a0a0a]"
                              : "h-4 w-4 text-white"
                          }
                        />
                      )}
                    </button>
                  );
                })}
                <label
                  className="relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-[2px] border-2 border-dashed border-white/35 text-[9px] font-bold uppercase tracking-[0.04em] text-white/65 hover:border-white"
                  title="Custom text colour"
                >
                  <span aria-hidden="true">+</span>
                  <input
                    type="color"
                    aria-label="Custom text colour"
                    value={style.color}
                    onChange={(event) =>
                      onChange({ ...style, color: event.target.value })
                    }
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
              </div>
            </div>

            {/* Background color */}
            <div className="space-y-2">
              <p className={sectionLabel}>Background</p>
              <div className="flex flex-wrap items-center gap-2">
                {SUBTITLE_BACKGROUND_SWATCHES.map((swatch) => {
                  const selected = style.background === swatch.value;
                  return (
                    <button
                      key={swatch.value}
                      type="button"
                      aria-label={`${swatch.label} background`}
                      aria-pressed={selected}
                      title={swatch.label}
                      onClick={() =>
                        onChange({ ...style, background: swatch.value })
                      }
                      className={`flex h-8 w-8 items-center justify-center rounded-[2px] border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] ${
                        selected
                          ? "border-accent ring-2 ring-accent ring-offset-2 ring-offset-[#0a0a0a]"
                          : "border-white/30 hover:border-white"
                      }`}
                      style={{ backgroundColor: swatch.value }}
                    >
                      {selected && (
                        <CheckIcon
                          className={
                            isLightColor(swatch.value)
                              ? "h-4 w-4 text-[#0a0a0a]"
                              : "h-4 w-4 text-white"
                          }
                        />
                      )}
                    </button>
                  );
                })}
                <label
                  className="relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-[2px] border-2 border-dashed border-white/35 text-[9px] font-bold uppercase tracking-[0.04em] text-white/65 hover:border-white"
                  title="Custom background colour"
                >
                  <span aria-hidden="true">+</span>
                  <input
                    type="color"
                    aria-label="Custom background colour"
                    value={style.background}
                    onChange={(event) =>
                      onChange({ ...style, background: event.target.value })
                    }
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
              </div>
              <div className="space-y-2 pt-1">
                <label htmlFor="subtitle-bg-opacity" className={fieldLabel}>
                  <span>Background opacity</span>
                  <span className={fieldValue}>{opacityPercent}%</span>
                </label>
                <input
                  id="subtitle-bg-opacity"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={opacityPercent}
                  onChange={(event) =>
                    onChange({
                      ...style,
                      backgroundOpacity: Number(event.target.value) / 100,
                    })
                  }
                  className="kinema-range w-full cursor-pointer"
                />
              </div>
            </div>

            {/* Line height */}
            <div className="space-y-2">
              <label htmlFor="subtitle-line-height" className={fieldLabel}>
                <span>Line height</span>
                <span className={fieldValue}>
                  {style.lineHeight.toFixed(2)}
                </span>
              </label>
              <input
                id="subtitle-line-height"
                type="range"
                min={1.1}
                max={1.8}
                step={0.05}
                value={style.lineHeight}
                onChange={(event) =>
                  onChange({
                    ...style,
                    lineHeight: Number(event.target.value),
                  })
                }
                className="kinema-range w-full cursor-pointer"
              />
            </div>

            {/* Shadow */}
            <div className="space-y-2">
              <p className={sectionLabel}>Text shadow</p>
              <button
                type="button"
                aria-pressed={style.shadow}
                onClick={() =>
                  onChange({ ...style, shadow: !style.shadow })
                }
                className={`${chipClass(style.shadow)} w-full`}
              >
                {style.shadow ? "Shadow on" : "Shadow off"}
              </button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t-2 border-white/15 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center rounded-[2px] border-2 border-white/35 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-white/85 transition-colors hover:border-white hover:bg-white hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a]"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-[2px] border-2 border-accent bg-accent px-5 py-2 text-xs font-bold uppercase tracking-[0.12em] text-on-accent transition-colors hover:border-accent-strong hover:bg-accent-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a]"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    portalTarget
  );
}
