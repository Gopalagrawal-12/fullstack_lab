import { useState } from 'react';
import { config } from '../config.js';
import { QWERTY_ROWS } from '../engine/keyboardLayout.js';

/**
 * KeyboardHeatmap — Interactive QWERTY SVG colored along a single-hue error-red ramp.
 * Keys under backend's minPress threshold render hollow with "not enough data" legend.
 * Every key is keyboard-focusable with descriptive aria-label.
 */
export function KeyboardHeatmap({ keyStats = {}, minThreshold = config.typing.minKeyThreshold }) {
  const [selectedKey, setSelectedKey] = useState(null);

  const rowOffsets = [0, 18, 30, 50];

  const getKeyInfo = (keyChar) => {
    const stat = keyStats[keyChar] || keyStats[keyChar.toUpperCase()] || { presses: 0, errors: 0 };
    const presses = Number(stat.presses || 0);
    const errors = Number(stat.errors || 0);
    const enough = presses >= minThreshold;
    const errorRate = presses > 0 ? (errors / presses) * 100 : 0;
    return { key: keyChar, presses, errors, enough, errorRate };
  };

  return (
    <div className="hairline-all flex flex-col gap-4 bg-surface/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono-label text-pending">KEYSTROKE ERROR DIAGNOSTICS</span>
          <p className="mt-1 font-mono text-xs text-correct">
            {selectedKey
              ? `Key [${selectedKey.key.toUpperCase()}]: ${selectedKey.presses} presses · ${
                  selectedKey.enough ? `${selectedKey.errorRate.toFixed(1)}% error` : 'not enough data'
                }`
              : 'Hover or tab onto any key to inspect error rate.'}
          </p>
        </div>
        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-wider text-pending">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 border border-hairline-strong" /> &lt;{minThreshold} presses (not enough data)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 bg-error/80" /> High error %
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 640 195"
        className="w-full max-w-2xl"
        role="group"
        aria-label="QWERTY key error heatmap"
      >
        {QWERTY_ROWS.map((row, rIdx) =>
          row.map((def, cIdx) => {
            const info = getKeyInfo(def.key);
            const x = rowOffsets[rIdx] + cIdx * 44;
            const y = rIdx * 46 + 4;
            const intensity = info.enough ? Math.min(1, info.errorRate / 18) : 0;
            const fill = info.enough
              ? intensity > 0.05
                ? `rgba(244, 63, 94, ${(0.12 + intensity * 0.78).toFixed(2)})`
                : 'var(--color-surface)'
              : 'transparent';

            return (
              <g
                key={def.key}
                transform={`translate(${x}, ${y})`}
                tabIndex={0}
                role="button"
                aria-label={`Key ${def.key}, ${info.presses} presses, ${
                  info.enough ? `${info.errorRate.toFixed(1)} percent error` : 'not enough data'
                }`}
                onMouseEnter={() => setSelectedKey(info)}
                onFocus={() => setSelectedKey(info)}
                className="cursor-pointer focus:outline-none"
              >
                <rect
                  width="38"
                  height="38"
                  fill={fill}
                  stroke={
                    selectedKey?.key === def.key
                      ? 'var(--color-accent)'
                      : info.enough
                        ? 'var(--color-hairline-strong)'
                        : 'var(--color-hairline)'
                  }
                  strokeDasharray={info.enough ? undefined : '3 2'}
                  strokeWidth="1.5"
                />
                <text
                  x="19"
                  y="23"
                  textAnchor="middle"
                  fill="var(--color-correct)"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                  fontWeight="600"
                >
                  {def.key.toUpperCase()}
                </text>
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}
