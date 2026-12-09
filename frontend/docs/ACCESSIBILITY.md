# Accessibility (`ACCESSIBILITY.md`)

- Landmarks (`header`, `main`, `nav`), skip link (`Skip to pit wall`), 2px offset `--color-accent` focus rings.
- All three themes (`night`, `paper`, `contrast`) audited for WCAG AA text contrast.
- Respects `prefers-reduced-motion` and provides explicit Calm Mode toggle.
- No flashing elements (>3 Hz).
- `axe-core` automated checks across routes in F9/F10.

## F9 Contrast & Route Audit Results
- **Night Circuit**: `--color-pending` tuned to `#8990A2` (>= 5.0:1 against `#1A1D24` surface and `#0F1115` bg).
- **Paper Timing**: `--color-accent` tuned to `#946200` with `#FFFFFF` ink (>= 5.4:1 contrast).
- **High Contrast**: `#000000` bg, `#FFFFFF` text, `#FACC15` accent with `#000000` ink, `2px` hairlines, 0% grain.
- **Automated Checks**: `polishAudit.test.jsx` runs WCAG AA contrast ratio assertions across all 3 themes and `axe-core` across 9 core routes with zero serious or critical violations.
