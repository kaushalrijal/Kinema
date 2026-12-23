---
name: Kinema
description: A film-strip catalogue — ink structure on paper, white cells on film-black, one action blue.
colors:
  action-blue: "#2563eb"
  action-blue-strong: "#1d4ed8"
  action-contrast-light: "#ffffff"
  action-blue-dark: "#3b82f6"
  action-blue-dark-strong: "#60a5fa"
  action-contrast-dark: "#0a0a0a"
  paper-light: "#faf9f7"
  cell-light: "#ffffff"
  ink-light: "#111111"
  ink-2-light: "#4a4a4a"
  rail-light: "#111111"
  perf-light: "#faf9f7"
  paper-dark: "#0a0a0a"
  cell-dark: "#111111"
  ink-dark: "#f0f0f0"
  ink-2-dark: "#a4a4a4"
  rail-dark: "#f0f0f0"
  perf-dark: "#0a0a0a"
  film-black: "#0a0a0a"
typography:
  display:
    fontFamily: "Archivo Black, Poppins, system-ui, sans-serif"
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: "-0.01em"
  section-title:
    fontFamily: "Archivo Black, Poppins, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Poppins, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.12em"
rounded:
  cell: "2px"
  perf: "1px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  gutter-sm: "16px"
  gutter-md: "24px"
  gutter-lg: "32px"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.action-contrast-light}"
    typography: "{typography.label}"
    rounded: "{rounded.cell}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.action-blue-strong}"
    textColor: "{colors.action-contrast-light}"
    rounded: "{rounded.cell}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink-light}"
    typography: "{typography.label}"
    rounded: "{rounded.cell}"
    padding: "10px 20px"
  badge:
    backgroundColor: "{colors.cell-light}"
    textColor: "{colors.ink-light}"
    typography: "{typography.label}"
    rounded: "{rounded.cell}"
    padding: "2px 8px"
  field:
    backgroundColor: "{colors.cell-light}"
    textColor: "{colors.ink-light}"
    typography: "{typography.body}"
    rounded: "{rounded.cell}"
    padding: "8px 12px"
  poster-card:
    backgroundColor: "{colors.cell-light}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.cell}"
  player-shell:
    backgroundColor: "{colors.film-black}"
    textColor: "{colors.action-contrast-light}"
    rounded: "{rounded.cell}"
---

# Design System: Kinema

## Overview

**Creative North Star: "The Film Strip"**

Kinema takes its structure from the wordmark in `public/K/`: each letter sits in its own white cell, framed by heavy ink, with a perforated rail above and below. The interface is that strip enlarged to page scale. Rails are real dividers, artwork sits inside hard 2px cells, and headings are set in the heavy grotesque caps of the mark. Nothing floats on rounded cards or gradient scrims; the page reads like a well-kept reel of film.

The world has two polarities of one mark. In light mode, ink structure sits on warm paper stock with white cells. In dark mode the mark inverts: film-black ground, near-black cells framed in white, a white rail with dark perforations. Both modes share a single action blue, used only where the visitor can act — never as decoration.

Density is editorial: generous page gutters, posters in a calm responsive grid, metadata quiet in small tracked caps. Depth is flat and structural; frames, rails and hard offset shadows do the work that blur and elevation usually do. The custom player is the screen as a film cell: always film-black and white inside its frame in either theme, with a perf rail along the control bar.

**Key Characteristics:**
- Film-strip geometry: perforated rails, hard 2px frames, 2px corners.
- Polarity, not a filter: light is ink-on-paper; dark is white-cells-on-film-black.
- One action blue, reserved for play, primary action, progress, focus and active state.
- Archivo Black caps for titles, Poppins for reading, tracked uppercase for labels.
- Flat surfaces with hard edges and hard offset shadows; no soft elevation.
- Artwork stays bright and unwashed; captions live on solid cells, never gradient scrims.

## Colors

The palette is a two-tone ink/paper system plus one signal blue; every other color on screen comes from poster and still artwork.

### Primary
- **Action Blue** (`action-blue`, plus `action-blue-dark` in dark mode): primary buttons, the play button, progress fill and play head, focus rings, active nav and selected states, player accents. Its scarcity is what makes it read as "act here".
- **Action Blue Strong** (`action-blue-strong`, `action-blue-dark-strong`): hover/active darkening of Action Blue only.
- **Action Contrast** (`action-contrast-light` on light-mode blue, `action-contrast-dark` on dark-mode blue): text and glyphs on blue fills; flips polarity with the blue so contrast stays above 5:1.

### Neutral
- **Paper** (`paper-light`, `paper-dark`): page ground in each polarity.
- **Cell** (`cell-light`, `cell-dark`): raised surfaces — poster frames, caption cells, form fields, dropdown panels.
- **Ink** (`ink-light`, `ink-dark`): primary type, hard frames, rails, inverted active cells.
- **Ink-2** (`ink-2-light`, `ink-2-dark`): secondary type, years, overviews, placeholder text; still clears AA on its ground.
- **Rail / Perf** (`rail-*`, `perf-*`): the band and hole colors of the sprocket divider, swapped between polarities.
- **Film Black** (`film-black`): the player's constant ground and floating player-menu surface in both themes.

### Named Rules
**The One Blue Rule.** Action Blue appears only where the visitor can act or where playback is progressing: primary buttons, play, progress/play head, focus rings, active/selected states. Never use it for decoration, body text, or large fills.

**The Polarity Rule.** Dark mode is the mark's negative, not a tinted light mode: film-black ground, near-black cells framed in white, white rails with dark holes, and black text on the lighter dark-mode blue.

**The Bright Artwork Rule.** Posters and stills are never dimmed, tinted or covered by gradient scrims. Text over imagery sits on a solid ink or film-black cell with a 2px frame.

## Typography

**Display Font:** Archivo Black (with Poppins, system-ui, sans-serif)
**Body Font:** Poppins (with system-ui, sans-serif)
**Label Font:** Poppins, bold, uppercase and tracked

**Character:** Heavy grotesque caps echo the letterforms inside the mark's cells; Poppins keeps overviews, metadata and controls calm and legible. Display type is always uppercase and tight; labels are small, bold, uppercase and widely tracked so each says exactly one thing.

### Hierarchy
- **Display** (400, `clamp(1.75rem, 4vw, 3rem)`, 0.95): page titles; hero titles use `clamp(1.6rem, 3.4vw, 2.75rem)`. Uppercase, tight tracking, balanced wrapping.
- **Section title** (400, 18px, 1.25): rails and "You may also like" headings, prefixed by a thin perf band.
- **Title** (600, 14px, snug): poster card names under the cell; two-line clamp.
- **Body** (400, 16px, 1.6): overviews and reading copy, capped near 65ch; secondary text uses Ink-2.
- **Label** (700, 11–13px, 0.08–0.2em, uppercase): badges, buttons, nav, eyebrows, player chips, menu headers.

### Named Rules
**The Caps-Are-Structure Rule.** Display caps belong to titles, buttons and cells that frame content. Never set paragraphs or overviews in caps.

**The One Message Rule.** Each label says exactly one thing ("Watch now", "Popular movies", "Back 10 seconds"); no stacked eyebrows or decorative subtitles.

## Layout

Every surface sits in a single `max-w-7xl` (1280px) container with 16px gutters on mobile, 24px at `sm`, and 32px at `lg`. Sections are separated by 24–48px and by real sprocket rails: a 22px full band for hero/header transitions, a 10px rail above page and section titles, and a 4px ink-dash rule where a full band would be too loud.

The poster grid is the shared catalogue measure: 2 columns on mobile, 3 at `md`, 4 at `lg`, 5 at `xl`, with 16/20/24px gaps. Carousels scroll horizontally with hidden scrollbars and a drifting arrow cue at the trailing edge. Watch pages stack the full-width 16:9 player above metadata; series season/episode selects sit below it. The player is a hard-framed film cell with a top chip row (title left, source right), a bottom perf rail and control bar, and settings menus that float above the video on desktop (`sm`) but drop below the frame on mobile so short 16:9 players never clip them.

**Responsive rules:** below 360px the player's icon buttons narrow to 28px and the time readout hides; from 360px up the current time shows, and from `sm` the full `current / duration` pair, volume slider, speed and audio controls appear. Touch taps on the video wake the controls instead of toggling playback.

## Elevation & Depth

The system is flat. Depth is conveyed by hard 2px frames, tonal cells on paper/film-black, and layering order — not soft shadows or blur. The only shadows are hard offset blocks on floating player surfaces and the mobile menu panel (`4px 4px 0`), which read as a second sheet of film laid on top. The player uses a light backdrop blur only behind its chrome bars to keep white type legible over moving video.

### Shadow Vocabulary
- **Hard sheet** (`box-shadow: 4px 4px 0 0 rgba(0,0,0,0.65)`): player settings menus and the mobile nav dropdown; pairs with a 2px white or ink border.
- **Hard chip** (`box-shadow: 3px 3px 0 0 rgba(0,0,0,0.6)`): the "Tap to unmute" chip over video.

### Named Rules
**The Flat-Frames Rule.** Surfaces are flat at rest and in hover. Elevation is a hard offset shadow on a bordered sheet, never a blurred drop shadow or glass panel.

## Shapes

Corners are nearly square: 2px radius on cells, buttons, badges, fields, cards and the player frame; 1px on rails and progress segments. Borders are always 2px and fully opaque ink, white or Action Blue — no hairline grays. Silhouettes come from the film strip: repeating rectangular perforations, hard rectangular frames, square play buttons and bar-shaped progress/volume indicators. Pills, circles and large rounded cards are absent; the only rounded element is a tiny spinner square.

## Components

### Buttons
- **Shape:** 2px radius, 2px border, uppercase bold tracked label.
- **Primary:** Action Blue fill, Action Contrast text, 20px/10px padding (`btn-primary`); used for Watch now, Try again, search submit and the idle play button.
- **Secondary:** transparent fill with ink border and ink text, 20px/10px padding (`btn-secondary`); hover inverts to ink fill with paper text — a flap flipping. `aria-pressed="true"` fills with Action Blue.
- **Icon buttons:** 32px square (36px at `sm`) on the player, 28px under 360px; white glyph on film-black with a white/15 hover wash and white focus ring. Navbar icon buttons use 2px ink borders on paper/cell.
- **Focus:** 2px ring in Action Blue (white on film-black) with a 2px offset to the surface; focus is never removed.

### Chips (badges)
- **Style:** hard 2px ink frame, cell background, 11px bold uppercase text with 0.12em tracking, 2px radius, 2px/8px padding.
- **Variants:** `badge-accent` swaps to Action Blue with contrast text for selected/highlighted state. On artwork, chips sit in the top-left corner of the poster cell; in the player, title/source chips use white/25 frames on film-black/75 with backdrop blur.

### Cards / Containers
- **Poster card:** 2:3 cell with 2px ink frame and 2px radius; artwork is unfiltered. Hover/focus shifts the frame to Action Blue and fades in a centered 48px Action Blue play square (visual cue only; the whole card is one link). Caption sits below on paper: 14px semibold title with hover underline, then year left and ★ rating right in 12px Ink-2/ink.
- **Caption cell (hero):** solid cell with 2px ink frame, 20–28px padding, overlapping the still on desktop; holds display title, badges, overview and primary action.
- **Floating panel:** film-black surface, 2px white border, 2px radius, hard offset shadow, hidden scrollbar, 8px vertical padding.

### Inputs / Fields
- **Style:** 2px ink border, cell fill, 2px radius, 12px/8px padding, 14px Poppins text, Ink-2 placeholder.
- **Focus:** 2px Action Blue ring with 2px offset to paper.
- **Search:** navbar field with a clear button inside and a 2px ink-framed suggestion panel beneath; search submit and theme toggle are square Action Blue icon buttons.
- **Selects:** same field treatment; native select on watch series for season and episode.

### Navigation
- Sticky top bar on Paper at 95% with backdrop blur and a full sprocket rail beneath it. Logo wordmark left; links in 13px bold uppercase with 0.08em tracking; active link is an inverted cell (ink fill, paper text), inactive links are transparent with an ink border on hover. Search field, search button and theme toggle sit right. On mobile the menu collapses behind a 2px ink-framed hamburger and opens as a bordered cell list.

### Signature: Kinema Player
- **Frame:** 16:9 film cell with 2px ink border in both themes, film-black interior, 2px radius; fullscreen removes the border and fills the viewport.
- **Idle state:** bright backdrop still with a centered 64px Action Blue play square and a framed title chip bottom-left.
- **Chrome:** always film-black/white regardless of site theme. Top row: framed title chip and "via Provider" source chip. Bottom: 10px white perf rail over a film-black/95 control bar.
- **Seek bar:** 6px track (white/25) with white/40 buffered fill, Action Blue progress fill and a white-ringed blue play head; invisible full-width range input for keyboard/touch; hover time tooltip in a framed film-black chip.
- **Controls:** play/pause/replay, ±10s skip (glyph includes "10"), mute + blue volume slider (desktop), time readout, quality label, speed label, captions toggle (blue when on), audio language label, download, PiP, fullscreen; mobile collapses speed/audio/download/PiP into a "More" menu (Speed grid, Audio row, Download video row, Window row).
- **Menus:** one overlay anchored to the film frame; white 2px border, film-black fill, hard offset shadow, 10px tracked headers, 14px items with blue check marks, hidden-scrollbar scrolling. Desktop floats above the bar; mobile spans the frame width below the player. Captions and audio menus are searchable when long: captions shows "Subtitles · N languages", audio shows "Audio · Current" plus per-item provider attribution and quiet "Searching all sources…" / "Searching more sources…" status lines while discovery runs. Download lists quality choices with "Audio: Current" above them.
- **States:** buffering spinner (square, Action Blue top edge), muted-autoplay "Tap to unmute" chip, transient toast under the top chips (including "Download started" and audio-switch messages), error overlay with framed alert icon, plain explanation and an Action Blue "Try another source" button. Controls auto-hide after 3s of playback idle and return on pointer, touch or focus.

## Do's and Don'ts

### Do:
- **Do** build structure from the mark: perforated rails as real dividers, 2px hard frames, 2px corners, Archivo Black caps.
- **Do** keep Action Blue for action and playback progress only — one blue thing per decision.
- **Do** invert polarity completely in dark mode: film-black ground, near-black cells with white frames, white rails with dark holes, black text on the lighter blue.
- **Do** leave artwork bright and place text on solid cells with 2px frames.
- **Do** keep the player chrome film-black/white in both themes, with menus dropping below the frame on mobile and floating above the bar on desktop.
- **Do** keep source attribution quiet: provider names sit in small tracked caps under audio languages, never as extra buttons or badges.
- **Do** use flat surfaces and hard offset shadows for floating sheets; use 2px focus rings everywhere.

### Don't:
- **Don't** use rounded cards, pills, large radii or soft blurred drop shadows.
- **Don't** put gradient scrims over posters or stills, or gradient-fill text.
- **Don't** use Action Blue for decorative accents, large backgrounds or body copy.
- **Don't** introduce a third theme color or a second accent hue; artwork supplies all other color.
- **Don't** use third-party embed iframes, provider pages, popups or ad scripts inside or around the player.
- **Don't** let the player's controls overflow or clip: at narrow widths buttons shrink, the duration hides, and settings drop below the frame.
