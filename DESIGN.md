# Design

Direction **D1 "Instrument"**, ratified 2026-08-16 (`.scratch/baby-log-book/issues/11-visual-design-direction.md`). The token file `src/styles/tokens.css` is the whole of the visual system; nothing else in the app may name a colour, radius or font size directly. This document describes it — the tokens are the source of truth.

## Theme

Three appearances, driven by the local wall clock, not by a toggle and not by `prefers-color-scheme` (ADR-0008). The clock can only ever make it darker, never lighter; after 19:00 there is no light mode at all.

- **day** — a sunlit kitchen table at 11am. Near-white ground `oklch(0.975 0 0)`, white surfaces.
- **night** — lamps on. Warm-neutral dark ground `oklch(0.17 0.006 60)`.
- **deep** — 23:00 to Day Start, an unlit room. Ground `oklch(0.09 0.005 60)`; peak ink luminance capped at 0.78 (still ≥10:1); shadows removed entirely.

`<html>` carries `data-appearance="day|night|deep"` and `data-theme="light|dark"` (for Pico's assets), written by an inline resolver before first paint. Manual override: Automatic / Always day / Always night — no "always deep".

## Color

One *action* hue plus six category hues (ADR-0026 amends D1's original one-hue rule). Surfaces sit at chroma 0; all warmth lives in the accent and nowhere else — no category hue enters the accent's 35–70° band.

- Accent (day): `oklch(0.55 0.15 45)` — a burnt orange; night `oklch(0.78 0.14 65)`; deep `oklch(0.66 0.11 60)`.
- Ink ramp per appearance: `--ink` (body, 15.9:1 day), `--ink-2` (secondary, 8.3:1), `--ink-3` (tertiary, ≥5:1).
- Surfaces: `--ground`, `--surface`, `--surface-2`, `--surface-raised`; lines: `--line`, `--line-strong`. `--surface-raised` is the control that is ON (the seg thumb): equal to `--surface` in day, a step *lighter* than its track in night and deep, where shadows cannot carry the raise.
- `--warn` and `--live` both resolve to `--accent`: overdue is the due bar adopting the brand colour, full, its label turned to `overdue`. There is no red, no second escalation state.
- Entry-type tokens carry four roles per type and appearance — `--t-<type>` (solid fill), `--t-<type>-ink` (on-fill ink: white in day/night, capped at L 0.78 in deep), `--t-<type>-soft` (tint) and `--t-<type>-soft-ink` (ink on the tint). Seven hues, evenly spread, all skipping the accent band: feed rose 15°, tummy time moss 100°, meal green 150°, nappy teal 215°, measurement blue 250°, sleep indigo 285°, milestone plum 330°. Moss was the last gap left between the accent's upper edge and meal green, so an eighth type reopens the palette rather than picking a leftover (ADR-0027). Deep night dims fills to L≈0.35 with chroma halved. Every pair is contrast-verified ≥4.5:1. Glyph and label stay on every surface, so identification never *depends* on the hue (ADR-0026); overdue never adopts a category hue.
- Components reach the type colour through one attribute: `data-t="feed|sleep|nappy|meal|tummy|measure|milestone"` resolves the generic `--t` / `--t-ink` / `--t-soft` / `--t-soft-ink` roles (plumbing at the top of `components.css`). Colour lands on the timeline glyph discs, fan pills, filter type-chips (soft tint idle → solid fill active), the live grid's due bars and live-pills, stat-card bars and marks, the day grid's blocks and marks, and typed sheet headers; forms stay Pico-neutral.
- The **day grid** is the densest use of the seven hues in the app, and the guards are what make that safe: the legend names every hue with its glyph and its word, every week column carries a visually-hidden ordered list of its Entries, the day view labels its blocks, and the accent appears exactly once on the screen — the now line. Its legend chips are deliberately quieter than the filter rail's (hue in the glyph disc, tint on the chip) because all seven start pressed at once, which is the one arrangement solid fills turn into confetti.
- A non-type chip's active state is an ink inversion, never the accent — the accent belongs to actions.

## Typography

One family: `system-ui` stack (`--font-ui`), no webfont — the 3am first paint waits for nothing. Weights 400 / 500 / 650 (`--fw-*`).

- Scale `--fs-0` 0.75rem → `--fs-8` 3rem, fixed rem, tight steps.
- The hero figures ("2h 10m") are 70% of `--fs-7` at **weight 300**: loud through size at a light weight. The header's two figures (sleep | feed) are the same idea two steps down — `--fs-4` at the normal weight, each under its column title ("Sleep" / "Feed", `--fs-3` medium) and beside its state word on one line (`awake 30m`, `since last feed 2h10`, the word `--fs-1` in the secondary ink; a word too long for the line, `seit letzter Mahlzeit`, drops the figure to a line of its own rather than being cut) — so they stay the biggest thing in the header without shouting. The due word under it (`due:`, `wake up in:`, `overdue:`) is `--fs-1` in the secondary ink; the bar's figures are `--fs-1` and keep the normal weight when overdue: the colour and the word carry the shift.
- Numbers everywhere use tabular lining figures: `--num-feature: 'tnum' 1, 'lnum' 1`.
- `html { font-size: 16px }` pins Pico's document-oriented root scaling; this is an application.

## Spacing, radii, elevation

- Spacing `--sp-1` 0.25rem → `--sp-7` 3rem.
- Radii `--r-0` 4px (the header's due bars), `--r-1` 10px, `--r-2` 16px, `--r-3` 26px.
- Tap floor `--tap: 48px`; the FAB is 62px, fan items 54px on a 62px pitch. The fan **curves around the FAB** rather than stacking above it — the row at the thumb sits beside the button, the rows above swing back to the right edge on a `cos(t·π/2)` arc carried by a per-row `--dx` — and all rows share one width, or both edges go ragged and the pills read as a scatter. **Ceiling: eight rows**, measured at 360×780 and asserted in `render.test.ts` ([ADR-0035](docs/adr/0035-a-fan-row-is-a-form-not-an-entry-type.md)).
- One `--shadow` token per appearance; `none` in deep night.
- Z-scale: header 10 → nav 20 → scrim 30 → fab 40 → sheet 50 → toast 60.

## Motion

- Durations `--dur-1` 120ms, `--dur-2` 190ms, `--dur-3` 280ms, `--dur-4` 900ms (the due bar's fill sweeping in on open, after `--delay-4` 500ms); ease `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out-quint).
- Motion conveys state only; a reduced-motion block is the sole place `!important` is allowed.

## Components

Pico v2 is the framework, imported into `@layer framework` so app styles never out-specify it; 63 of its 149 tokens are mapped in `tokens.css`. **Two Pico defaults bite anything new** and are worth knowing before debugging them again: it ships a `.grid` utility that turns an element into an auto-fit column grid above 768px (which is why the day grid's classes are `daygrid-*`), and it gives every `button` a 16px bottom margin, which silently adds a row of dead space to any custom control built out of buttons — the fan paid this six times over, 80px, until [ADR-0035](docs/adr/0035-a-fan-row-is-a-form-not-an-entry-type.md), so `margin: 0` is not optional decoration on a stack of buttons. Custom components live in `src/styles/components.css`: app shell + header, the live grid (sleep | feed) with its quiet line under it (today's intake, `650 ml today` or `650 ml · 2 meals`, with the feed count in place of the millilitres on a day without a bottle, and the last poop); each column closes with its due word over its due bar — the word (`due:`, `wake up in:`, `overdue:`) on a line of its own, and under it the bar: the share of the interval that has run, filled from the left toward the clock face at its right end, the countdown at its left (`55m ······ → 21:18`, unsigned — the word above says which way it counts; the arrow is one glyph for every language, hidden from screen readers, which hear `at` instead), two layers of the same figures with the upper one clipped to the fill so they stay legible on both sides of the edge — which is also the live marker: grey while idle, the type colour while that column's session runs or it is next due, the accent, full and reading `overdue 20m`, once overdue (a running Sleep's bar fills toward the end of its allowance, the Nap Length or the Day Start, and reads `wake up in 25m`, then `woke up due 30m ago`, [ADR-0046](docs/adr/0046-a-running-sleep-fills-toward-the-nap-length-or-the-day-start.md)), sync status line, timeline rows, stale-Sleep banner, FAB + fan (FAB at `bottom: 76px` clearing the tab bar), bottom sheet, segmented control (`[role=tab]`), toast, bottom tab bar (3 destinations), chips + filter rail, stat cards (hand-drawn bars, numbers stated as text), settings, the day grid (hour gutter, sticky weekday strip, full-width Entries in three layers — sleep ground, sessions, instants — and the now line) with its legend, and the chrome-less claim page.

- Forms and standard controls are Pico as shipped.
- Layout is mobile-first, one column, thumb-zone driven; nothing may compete with the FAB.
