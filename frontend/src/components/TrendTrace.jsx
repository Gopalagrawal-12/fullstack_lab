import { useMemo, useState } from 'react';

/**
 * TrendTrace — Custom SVG telemetry line chart with ruler ticks, last-point label,
 * and crosshair readout. Handles 0, 1, and many points gracefully.
 */
export function TrendTrace({
  title,
  points = [],
  unit = '',
  strokeColor = 'var(--color-accent)',
  height = 160,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const w = 520;
  const pad = 16;

  const parsed = useMemo(() => {
    if (!points || points.length === 0) return { items: [], min: 0, max: 100, path: '', area: '' };
    const vals = points.map((p) => Number(p.value ?? p.wpm ?? p.acc ?? 0));
    const min = Math.floor(Math.min(...vals) * 0.9);
    const max = Math.ceil(Math.max(min + 10, ...vals) * 1.05);

    const items = points.map((p, idx) => {
      const val = vals[idx];
      const x = points.length === 1 ? w / 2 : pad + (idx / (points.length - 1)) * (w - pad * 2);
      const y = height - pad - ((val - min) / Math.max(1, max - min)) * (height - pad * 2);
      return { x, y, val, label: p.label || `Lap ${idx + 1}` };
    });

    const path = items
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const area =
      items.length > 1
        ? `${path} L ${items[items.length - 1].x.toFixed(1)} ${height - pad} L ${items[0].x.toFixed(1)} ${height - pad} Z`
        : '';

    return { items, min, max, path, area };
  }, [points, height]);

  const active =
    hoverIdx !== null && parsed.items[hoverIdx]
      ? parsed.items[hoverIdx]
      : parsed.items[parsed.items.length - 1] || null;

  return (
    <div className="hairline-all flex flex-col gap-3 bg-surface/40 p-4">
      <div className="flex items-center justify-between font-mono-label text-pending">
        <span>{title}</span>
        {active ? (
          <span className="font-tabular text-correct">
            {active.label}: <strong className="text-accent">{active.val}{unit}</strong>
          </span>
        ) : (
          <span>NO DATA</span>
        )}
      </div>

      {parsed.items.length === 0 ? (
        <div className="flex h-36 items-center justify-center font-mono text-xs text-pending">
          No telemetry points recorded.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${w} ${height}`}
          className="h-40 w-full overflow-visible"
          role="img"
          aria-label={`${title} trend chart`}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Ruler baseline & ticks */}
          <line
            x1={pad}
            y1={height - pad}
            x2={w - pad}
            y2={height - pad}
            stroke="var(--color-hairline-strong)"
          />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const tx = pad + t * (w - pad * 2);
            return (
              <line
                key={t}
                x1={tx}
                y1={height - pad}
                x2={tx}
                y2={height - pad + 5}
                stroke="var(--color-hairline-strong)"
              />
            );
          })}

          {parsed.area && <path d={parsed.area} fill={strokeColor} fillOpacity="0.1" />}
          {parsed.path && <path d={parsed.path} fill="none" stroke={strokeColor} strokeWidth="2" />}

          {parsed.items.length === 1 && (
            <circle cx={parsed.items[0].x} cy={parsed.items[0].y} r="5" fill={strokeColor} />
          )}

          {active && (
            <>
              <line
                x1={active.x}
                y1={pad}
                x2={active.x}
                y2={height - pad}
                stroke="var(--color-hairline-strong)"
                strokeDasharray="3 3"
              />
              <circle cx={active.x} cy={active.y} r="4" fill={strokeColor} />
            </>
          )}

          {parsed.items.map((pt, i) => (
            <rect
              key={i}
              x={pt.x - 10}
              y="0"
              width="20"
              height={height}
              fill="transparent"
              tabIndex={0}
              aria-label={`${pt.label}: ${pt.val}${unit}`}
              onMouseEnter={() => setHoverIdx(i)}
              onFocus={() => setHoverIdx(i)}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
