# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The author and friends — a personal project used by a small known group, not a public audience to grow. Future work serves their own experience of finding and playing something quickly.

## Product Purpose

Kinema is a free place to find and watch movies and shows: a TMDB-backed catalog (posters, ratings, overviews, trending/top-rated/popular rails) that resolves each title to a playable stream and plays it in Kinema's own player. Success is arrival-to-playback with zero friction, no ads, and no deception.

## Positioning

Open decision — no differentiator has been chosen. The product currently competes on convenience and presentation alone; do not invent a market claim without the owner's word.

## Operating Context

- Runs as a Next.js site (App Router, TypeScript, Tailwind) the owner develops and deploys personally.
- Catalog and artwork come from the TMDB API at runtime; TMDB attribution is a legal requirement of using it.
- Playback is resolved server-side by Kinema's own multi-provider resolver and played in the custom in-page player. No third-party embed iframes, no provider pages, no popups, no ad scripts.
- Provider chain is quality-first: movies try LookMovie, WatchOut, VixSrc, Castle, MeowTV; shows try WatchOut, MeowTV, VixSrc, Castle. LookMovie serves films only. Results are cached briefly and concurrent requests for the same title are deduplicated. Streams that need special request headers or same-origin delivery go through Kinema's HMAC-signed `/api/stream/proxy` (WatchOut, MeowTV, Castle, and external subtitle files).
- Video quality is not capped: HLS manifests are inspected for whatever heights the provider serves (1080p, 1440p, 4K/2160p, 8K/4320p, or anything else) and playback starts on the highest variant. Manual quality choices are generated from the manifest's actual levels.
- Subtitles combine the active provider's HLS tracks with OpenSubtitles v3 results via Stremio (no key required), normalized and deduplicated by language, preferring UTF-8/high-grade results. External SRT files are converted to WebVTT by the signed proxy. Captions are rendered by Kinema's own overlay (browser-native cue painting is hidden) so viewer styling is exact.
- Audio options are discovered across providers: VixSrc and WatchOut HLS audio tracks, Castle individual-language video tracks, and MeowTV server languages (English, Hindi, Auto). Choosing an option switches HLS tracks locally when possible, otherwise resolves the stream with an audio-specific `?audio=` parameter and reloads at the same position, play state, and caption language preference.
- Sources can be discovered and switched without leaving playback: `/api/stream/sources/[type]/[id]` probes the provider chain lazily, reports availability and max resolution per source, and switching reloads at the same position and play state. The source currently playing is always treated as available even if a discovery probe fails.
- Offline downloads are remuxed server-side by ffmpeg into a fragmented MP4 (`/api/stream/download/...`) carrying the chosen source, quality, and audio language, streamed to the browser with a descriptive filename; no re-encoding.
- Kinema hosts no media itself. Streams come from third-party sources; their availability is environmental and can change without notice.
- Light and dark themes, persisted; desktop and mobile web.

## Capabilities and Constraints

- Routes: home (hero + trending/top-rated/popular rails), movies (latest releases, newest first, paginated 20 per page), shows (latest premiered shows, newest first, paginated 20 per page), search (query + filters: genre/type/year/rating/sort), watch movie, watch series (season/episode selects), about (incl. contact form). Catalog pages clamp page numbers to 1–500 and have distinct metadata and friendly empty/error notices.
- Custom player: idle poster + one-click play, quality-and-sources menu (Quality levels with Auto + manifest variants; Sources with resolution badges, lazy availability discovery, checking/error/retry rows, offline rows disabled, current source always available), searchable captions menu (HLS and external WebVTT, many languages, language count and search) with a Subtitle style entry, searchable audio menu aggregating languages and sources (provider-labelled, with loading state while slower sources are queried), offline download menu (quality choices with the current audio language noted), playback speed, volume/mute, seek bar with buffered track and hover time, ±10s skip, fullscreen, picture-in-picture, keyboard shortcuts, buffering states, auto-hide controls, responsive mobile layout with touch-friendly panels. On mobile, audio and download live under the More menu; sources remain in the quality menu.
- Subtitle customization: a film-black portal dialog with live preview edits text size, bottom position, font (Poppins/system/serif/mono), weight, text colour, background colour and opacity, line height, and text shadow; Reset restores defaults. Changes apply live to the real subtitle overlay, persist in localStorage (`kinema:subtitle-style:v1`), and survive reloads and source switches. The dialog traps focus, locks body scroll, closes on Escape/backdrop/Done, and returns focus to the captions control.
- Missing-reel error states: provider failures and exhausted chains never expose technical logs. The player shows a designed in-frame state with a kind-specific eyebrow and headline — Stream unavailable / "Missing reel", Connection dropped / "No signal", Playback stopped / "Reel jammed", Something went wrong / "Projection hiccup" — plus short friendly copy. Desktop lists the checked provider chips (hidden on mobile for compactness). Primary action retries (fresh resolution with `refresh=1`; playback retries exclude the failed source); secondary action is "Browse latest" linking to `/movies` or `/shows`. APIs return structured `{ code, error, providers }` 502 responses while details are logged server-side.
- Resolution prefetches while the watch page is open; retry excludes the failed provider and asks the resolver for another source.
- Terminology: "Shows" (not "Series") across the UI.
- Legal framing is binding: the site must always present itself honestly as a catalogue that hosts no films or media, with playback supplied by third-party sources.
- Playback source availability is a hard external constraint: the UI must degrade gracefully (clear error state + retry) when a provider is unreachable, and the resolver/UI must never promise that a title will be available.
- The contact form on /about keeps its current behavior (owner's explicit instruction); label copy may improve.

## Brand Commitments

- Name: **Kinema**.
- The film-strip wordmark in `public/K/` (`1.png` light, `2.png` dark, `kinema-mark.png`, favicon `src/app/icon.png`) is the binding identity anchor. The owner explicitly wants the UI to derive from it — the soft gray/blue interface was called out as disconnected from the logo. Preserve the mark; visual work must speak its language.
- Honest, restrained voice; no shady-ad patterns, no deception, no popups, no iframes.

## Evidence on Hand

- Logo assets: `public/K/1.png`, `public/K/2.png`, `public/K/3.png`, `public/K/4.png`, `public/K/kinema-mark.png`; `src/app/icon.png`.
- Live TMDB catalog data (requires `.env` keys `NEXT_PUBLIC_API_KEY`, `NEXT_PUBLIC_BASE_URL`).
- Misc imagery in `public/` (`collage.jpg`, `brbad.jpg`, `play.png`, `overlay.png`, `profile.png`, `posters/`).
- Absences: no testimonials, press, customers, benchmarks, or pricing — it is a personal project; never fabricate any.

## Product Principles

1. Content first — artwork and catalog carry the experience; chrome recedes.
2. Honest framing — always a catalogue that hosts no media; never deceive, never hide where playback comes from.
3. Zero friction — prefetch while browsing, then one click from arrival to playback.
4. Restraint — no ads, no popups, no embed iframes, no deceptive patterns, no clutter.
5. Craft over breadth — a small surface, finished properly.
