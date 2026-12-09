import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { getCarIdentity } from '../engine/carLivery.js';
import { copy } from '../copy.js';
import { VerifiedSeal } from './VerifiedSeal.jsx';
import { useReducedMotion } from '../hooks/useReducedMotion.js';

/**
 * PhotoFinish — Race results hero.
 * - Proportional finish-line gap strip showing each car relative to the winner's timeMs
 * - Oversized tabular Net WPM, accuracy, time, and full Addendum A3 breakdown telemetry
 * - Custom SVG per-second WPM line trace with area hairline fill & crosshair readout
 * - Restrained "NEW BEST" stamp animation on PB
 */
export function PhotoFinish({ myResult, finalResults = [], currentUserId }) {
  const reduced = useReducedMotion();
  const [hoverIdx, setHoverIdx] = useState(null);

  const perSecond = useMemo(() => myResult?.breakdown?.perSecond || [], [myResult]);

  // Gap-proportional finish strip positions (winner at 96%, trailing finishers offset by time gap)
  const stripCars = useMemo(() => {
    const valid = finalResults.filter((r) => !r.dnf && typeof r.timeMs === 'number');
    if (valid.length === 0) return [];
    const leaderMs = Math.min(...valid.map((r) => r.timeMs));
    const maxGap = Math.max(2000, ...valid.map((r) => r.timeMs - leaderMs));

    return valid.map((r) => {
      const gap = Math.max(0, r.timeMs - leaderMs);
      const pct = Math.max(12, 94 - (gap / maxGap) * 74);
      return {
        ...r,
        pct,
        gapSec: (gap / 1000).toFixed(2),
        identity: getCarIdentity(r.userId, r.userId === currentUserId),
      };
    });
  }, [finalResults, currentUserId]);

  const trace = useMemo(() => {
    const w = 520;
    const h = 130;
    const pad = 12;
    if (perSecond.length === 0) return { points: [], path: '', area: '', w, h, maxVal: 100 };
    const maxVal = Math.max(40, ...perSecond);
    const pts = perSecond.map((val, idx) => {
      const x =
        perSecond.length === 1
          ? w / 2
          : pad + (idx / (perSecond.length - 1)) * (w - pad * 2);
      const y = h - pad - (val / maxVal) * (h - pad * 2);
      return { x, y, val, sec: idx + 1 };
    });
    const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area =
      pts.length > 1
        ? `${path} L ${pts[pts.length - 1].x.toFixed(1)} ${h - pad} L ${pts[0].x.toFixed(1)} ${h - pad} Z`
        : '';
    return { points: pts, path, area, w, h, maxVal };
  }, [perSecond]);

  const activePoint =
    hoverIdx !== null && trace.points[hoverIdx]
      ? trace.points[hoverIdx]
      : trace.points[trace.points.length - 1] || null;

  const bd = myResult?.breakdown;

  return (
    <section aria-label="Photo finish telemetry" className="flex flex-col gap-6">
      {/* Proportional Photo-Finish Strip */}
      {stripCars.length > 0 && (
        <div className="hairline-all relative overflow-hidden bg-surface px-4 py-4">
          <div className="mb-2 flex items-center justify-between font-mono-label text-pending">
            <span>PHOTO FINISH // GAP PROPORTION</span>
            <span>FINISH LINE</span>
          </div>
          <div className="relative h-24 w-full border-t border-hairline">
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-[6%] w-[2px] bg-accent"
            />
            {stripCars.map((c, idx) => (
              <div
                key={c.userId}
                className="absolute flex items-center gap-2 font-mono text-[10px]"
                style={{
                  left: `${c.pct}%`,
                  top: `${8 + (idx % 4) * 20}px`,
                  transform: 'translateX(-100%)',
                }}
              >
                <span className="text-pending">
                  {c.gapSec === '0.00' ? 'P1' : `+${c.gapSec}s`}
                </span>
                <span className="text-correct">{c.username}</span>
                <span
                  className="inline-block h-2.5 w-6 border border-correct/40"
                  style={{ backgroundColor: c.identity.primary }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Hero Numbers + Trace */}
      {myResult && (
        <div className="hairline-all grid gap-8 bg-surface p-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div>
              <div className="flex items-center gap-3">
                <span className="font-mono-label text-pending">OFFICIAL CLASSIFICATION</span>
                {myResult.isPersonalBest && (
                  <motion.span
                    initial={reduced ? false : { scale: 1.4, rotate: -10, opacity: 0 }}
                    animate={{ scale: 1, rotate: -2, opacity: 1 }}
                    transition={{ duration: 0.28 }}
                    className="notch-sm border border-accent bg-accent px-2.5 py-0.5 font-mono-label text-accent-ink"
                  >
                    {copy.status.newBest}
                  </motion.span>
                )}
              </div>
              <div className="font-display-hero mt-2 text-[104px] leading-none text-accent sm:text-[136px]">
                {myResult.netWpm}
              </div>
              <span className="font-mono-label text-pending">NET WPM</span>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-hairline pt-4 font-mono text-xs">
              <div>
                <span className="text-pending">ACC</span>
                <div className="font-tabular mt-1 text-xl text-correct">{myResult.acc}%</div>
              </div>
              <div>
                <span className="text-pending">TIME</span>
                <div className="font-tabular mt-1 text-xl text-correct">
                  {(myResult.timeMs / 1000).toFixed(2)}s
                </div>
              </div>
              <div>
                <span className="text-pending">GROSS</span>
                <div className="font-tabular mt-1 text-xl text-correct">
                  {bd?.grossWpm ?? myResult.grossWpm ?? myResult.netWpm}
                </div>
              </div>
            </div>

            <VerifiedSeal
              verified={myResult.verified}
              flagged={myResult.flagged}
              reasons={myResult.reasons}
            />
          </div>

          {/* Per-second WPM trace + detailed breakdown */}
          <div className="hairline-l flex flex-col justify-between gap-4 lg:col-span-7 lg:pl-8">
            <div className="flex items-center justify-between font-mono-label text-pending">
              <span>PER-SECOND TELEMETRY TRACE</span>
              {activePoint && (
                <span className="font-tabular text-accent">
                  S{activePoint.sec}: {activePoint.val} WPM
                </span>
              )}
            </div>

            <div className="relative w-full">
              <svg
                viewBox={`0 0 ${trace.w} ${trace.h}`}
                className="h-36 w-full overflow-visible"
                role="img"
                aria-label="Per-second WPM chart"
                onMouseLeave={() => setHoverIdx(null)}
              >
                <line
                  x1="12"
                  y1={trace.h - 12}
                  x2={trace.w - 12}
                  y2={trace.h - 12}
                  stroke="var(--color-hairline-strong)"
                  strokeWidth="1"
                />
                {trace.area && <path d={trace.area} fill="var(--color-accent)" fillOpacity="0.1" />}
                {trace.path && (
                  <path d={trace.path} fill="none" stroke="var(--color-accent)" strokeWidth="2" />
                )}
                {activePoint && (
                  <>
                    <line
                      x1={activePoint.x}
                      y1="10"
                      x2={activePoint.x}
                      y2={trace.h - 12}
                      stroke="var(--color-hairline-strong)"
                      strokeDasharray="3 3"
                    />
                    <circle cx={activePoint.x} cy={activePoint.y} r="3.5" fill="var(--color-accent)" />
                  </>
                )}
                {trace.points.map((pt, i) => (
                  <rect
                    key={i}
                    x={pt.x - 8}
                    y="0"
                    width="16"
                    height={trace.h}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(i)}
                    onFocus={() => setHoverIdx(i)}
                    tabIndex={0}
                    aria-label={`Second ${pt.sec}: ${pt.val} WPM`}
                  />
                ))}
              </svg>
            </div>

            {bd && (
              <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-4 font-mono text-xs sm:grid-cols-4">
                <div>
                  <span className="text-pending">KEYSTROKES</span>
                  <div className="font-tabular text-correct">
                    {bd.correctKeystrokes}/{bd.totalKeystrokes}
                  </div>
                </div>
                <div>
                  <span className="text-pending">BACKSPACES</span>
                  <div className="font-tabular text-correct">{bd.backspaces}</div>
                </div>
                <div>
                  <span className="text-pending">PEAK 5S</span>
                  <div className="font-tabular text-correct">{bd.peakWindowWpm} WPM</div>
                </div>
                <div>
                  <span className="text-pending">CADENCE</span>
                  <div className="font-tabular text-correct">
                    {bd.intervalMeanMs}ms ±{bd.intervalStdMs}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
