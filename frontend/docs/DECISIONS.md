# Engineering & Design Decisions Log

## Market Research Findings (Applied)
- **Monkeytype**: Frictionless zero-clutter typing bay, instant restart (`Tab + Enter` / `Esc + Enter`), granular post-run telemetry (`keyStats`, `perSecond`, `intervalMeanMs`, `intervalStdMs`), and diagnostic key heatmap.
- **TypeRacer**: Strict progress/error semantics (`stopOnError` during ranked races), standardized modes, live opponent progress.
- **F1 Pit Wall & Timing Towers**: Mandatory tabular numerals (`font-variant-numeric: tabular-nums`), snappy zero-lag numeric updates, 3-letter driver tags + left accent bar, micro-sector track mapping (`STRAIGHT`, `KINK`, `CORNER`, `HAIRPIN`).

## Architectural Decisions
1. **D-FE-01 — Direct Three.js over `@react-three/fiber` for `Track3D`**: Uses an imperative Three.js canvas driven by a `requestAnimationFrame` loop reading mutable progress/telemetry refs. Zero React reconciler overhead during 200 WPM typing and 8-car interpolation, with automatic accessible 2D fallback when WebGL is unavailable or reduced-motion/calm mode is active.
2. **D-FE-02 — Typing state outside React**: Hot-path keystroke state lives in a ref/external store (`TypingBay` + `typingEngine`), updating only the previous and current character DOM nodes directly and moving the single caret element via CSS `transform` (`translate3d`).
3. **D-FE-03 — `IBM Plex Mono` + `Barlow Condensed` via `@fontsource`**: Self-hosted, `font-display: swap`, explicit tabular numerals, and `font-variant-ligatures: none` in the typing bay so code symbols (`=>`, `!=`, `===`) remain unambiguously legible.
4. **D-FE-04 — Theme contrast & Pit Wall tokens**: Night Circuit (`#0F1115` bg, `#1A1D24` surface, `#E8EAF0` correct, `#7D8496` AA-adjusted pending text with `#5B6170` reserved for non-critical decorative ticks, `#FB5672`/`#F43F5E` error, `#FACC15` accent), Paper Timing (`#F4F1EA` warm paper), and High Contrast (`#000000` pure black, `#FFFFFF`, `2px` hairlines, 0% grain).
5. **D-FE-05 — 3D Track & Typing Physics Coupling**: `trackProfile.segments` maps `STRAIGHT` (plains/long straightaways) and `KINK`/`CORNER`/`HAIRPIN` (curved sectors with apex curbs and L/R direction from `dir`) onto a 3D Catmull-Rom spline. Typing velocity drives forward acceleration and throttle; idle time triggers engine-braking deceleration; mistakes trigger wheel-slip / rev-limiter dip, while spline distance `s` remains locked to authoritative char progress so cars never teleport or move backwards.
