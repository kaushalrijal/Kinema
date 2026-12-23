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
- Provider chain: VixSrc is primary; movies fall back through LookMovie, Castle, WatchOut, MeowTV, and shows through Castle, WatchOut, MeowTV. Streams that need special request headers or same-origin delivery go through Kinema's HMAC-signed `/api/stream/proxy` (WatchOut, MeowTV, Castle, and external subtitle files).
- Subtitles combine the active provider's HLS tracks with OpenSubtitles v3 results via Stremio (no key required), normalized and deduplicated by language, preferring UTF-8/high-grade results. External SRT files are converted to WebVTT by the signed proxy.
- Audio options are discovered across providers: VixSrc and WatchOut HLS audio tracks, Castle individual-language video tracks, and MeowTV server languages (English, Hindi, Auto). Choosing an option switches HLS tracks locally when possible, otherwise resolves the stream with an audio-specific `?audio=` parameter and reloads at the same position and play state.
- Offline downloads are remuxed server-side by ffmpeg into a fragmented MP4 (`/api/stream/download/...`) with the chosen quality and audio language, streamed to the browser with a descriptive filename; no re-encoding.
- Kinema hosts no media itself. Streams come from third-party sources; their availability is environmental and can change without notice.
- Light and dark themes, persisted; desktop and mobile web.

## Capabilities and Constraints

- Routes: home (hero + rails), movies (popular movies), shows (popular shows), search (query + filters: genre/type/year/rating/sort), watch movie, watch series (season/episode selects), about (incl. contact form).
- Custom player: idle poster + one-click play, quality selector (auto/manual), searchable captions menu (HLS and external WebVTT, many languages, language count and search), searchable audio menu aggregating languages and sources (provider-labelled, with loading state while slower sources are queried), offline download menu (quality choices with the current audio language noted), playback speed, volume/mute, seek bar with buffered track and hover time, ±10s skip, fullscreen, picture-in-picture, keyboard shortcuts, buffering/error/retry states, auto-hide controls, responsive mobile layout with touch-friendly panels. On mobile, audio and download live under the More menu.
- Resolution prefetches while the watch page is open; retry excludes the failed provider and asks the resolver for another source.
- Terminology: "Shows" (not "Series") across the UI.
- Legal framing is binding: the site must always present itself honestly as a catalogue that hosts no films or media, with playback supplied by third-party sources.
- Playback source availability is a hard external constraint: the UI must degrade gracefully (clear error state + retry on another source) when a provider is unreachable.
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
