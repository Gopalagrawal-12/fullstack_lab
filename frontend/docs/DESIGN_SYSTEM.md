# Design System — The Pit Wall (`DESIGN_SYSTEM.md`)

## Metaphor
Race-control timing tower, start lights, telemetry traces, stewards' inquiry, and racing licence. Structure relies on 1px hairlines, tick-mark rulers, 45° notched corners, and whitespace rather than filled cards.

## Color Tokens
- `--color-bg`: `#0F1115` (Night) / `#F4F1EA` (Paper) / `#000000` (High Contrast)
- `--color-surface`: `#1A1D24` (typing bay & overlays only)
- `--color-correct`: `#E8EAF0` / `#111317` / `#FFFFFF`
- `--color-pending`: `#7D8496` / `#5A5F6B` / `#B8BECB`
- `--color-error`: `#FB5672` / `#C81E3A` / `#FF5C77`
- `--color-accent`: `#FACC15` / `#B47800` / `#FACC15` (caret, 1st place, single primary CTA, active row)

## Typography
- Display: `Barlow Condensed` (600, 700, 800) with tabular numerals (`font-variant-numeric: tabular-nums`)
- Mono: `IBM Plex Mono` (400, 500, 600, 700), ligatures disabled in typing bay

## Banned Patterns
No rounded boxes, no drop-shadow stacks, no pill filter chips, no gradient hero banners, no 3-column feature grids, no emojis, no stock icon packs, no generic gray skeleton bars.

## F1 Primitive Components
- `PitButton`: `primary` (notched accent), `secondary` (hairline), `danger` (notched error border), `ghost`.
- `PitInput`: bottom + left hairline input, `aria-invalid`, `aria-describedby` linked to mono error message.
- `ModeDial` & `UnderlineTabs`: WAI-ARIA `radiogroup` with detent ticks, sliding underline, Left/Right/Up/Down/Home/End keyboard navigation.
- `RadioToastStack`: bottom-left `RACE CONTROL:` strip, `aria-live="polite"`, max 3 stacked.
- `RulerSkeleton`: CSS transform scanning strip over tick marks.
- `EmptyState` / `ErrorState`: dry Pit Wall copy + glyph / backend `error.code` + retry action.
- `SplitFlapNumber`: first-mount `translateY` roll-in, instant under reduced motion/calm mode.
- `/styleguide`: hidden inspection matrix across all 3 themes (`night`, `paper`, `contrast`).

## Signature Telemetry & Arena Components (F4–F6)
- `StartLights`: 5-pod rAF gantry driven by `startAt - serverNow()`.
- `TimingTower`: notched rank cells, 1st-place accent, 3-letter callsigns, FLIP rank transitions.
- `TypingBay`: 3-line auto-scrolling cockpit, transform caret, imperative DOM updates, ligatures disabled.
- `Track3D` & `Track`: Three.js 3D spline circuit generated from `trackProfile` (`STRAIGHT` plains, `KINK`/`CORNER`/`HAIRPIN` turns with curbs, typing-driven acceleration/deceleration/corner slip) with automatic accessible 2D ruler lane fallback.
- `PhotoFinish`: proportional finish-gap strip, hero Net WPM, SVG per-second telemetry trace with crosshair, and restrained `NEW BEST` stamp.
- `VerifiedSeal`: notched `VERIFIED BY SERVER` or `.hazard-tape` `UNDER REVIEW` with `reasons` dictionary.
