import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { getCarIdentity } from '../engine/carLivery.js';
import { liveProgressMap } from '../stores/raceStore.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { Track3D } from './Track3D.jsx';

/**
 * Top-down motorsport car logo SVG (F1/GT silhouette with wings, slick wheels, halo cockpit & livery stripe).
 */
const CarLogo2D = memo(function CarLogo2D({ primary, stripe, isGhost = false, compact = false }) {
  const w = compact ? 28 : 36;
  const h = compact ? 14 : 18;
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 36 18"
      aria-hidden="true"
      className={isGhost ? 'opacity-70' : ''}
    >
      {/* Rear & Front exposed slick wheels */}
      <rect x="4" y="1" width="6" height="3" fill="#0B0E14" stroke={primary} strokeWidth="0.8" />
      <rect x="4" y="14" width="6" height="3" fill="#0B0E14" stroke={primary} strokeWidth="0.8" />
      <rect x="23" y="1.5" width="6" height="2.8" fill="#0B0E14" stroke={primary} strokeWidth="0.8" />
      <rect x="23" y="13.7" width="6" height="2.8" fill="#0B0E14" stroke={primary} strokeWidth="0.8" />

      {/* Rear wing */}
      <path
        d="M2 3 L5.5 3 L5.5 15 L2 15 Z"
        fill={isGhost ? 'none' : stripe}
        stroke={primary}
        strokeWidth="1.1"
        strokeDasharray={isGhost ? '2 1.5' : undefined}
      />

      {/* Sculpted aerodynamic monocoque body */}
      <path
        d="M5 5.2 L19 4.5 L30.5 6.8 L33 9 L30.5 11.2 L19 13.5 L5 12.8 Z"
        fill={isGhost ? 'none' : primary}
        stroke={primary}
        strokeWidth="1.2"
        strokeDasharray={isGhost ? '3 2' : undefined}
      />

      {/* Center livery racing stripe */}
      <rect x="8" y="8" width="19" height="2" fill={stripe} opacity={isGhost ? 0.65 : 1} />

      {/* Halo / cockpit visor */}
      <ellipse cx="16.5" cy="9" rx="4.2" ry="2.2" fill="#090C12" stroke="#F8FAFC" strokeWidth="0.7" />

      {/* Front aerodynamic wing */}
      <path
        d="M30.5 3.5 L34.5 4.5 L34.5 13.5 L30.5 14.5 Z"
        fill={isGhost ? 'none' : stripe}
        stroke={primary}
        strokeWidth="1"
      />
    </svg>
  );
});

/**
 * Track — Dual-mode circuit instrument:
 * 1. 3D WebGL model space (`Track3D`) built from `trackProfile` segments (STRAIGHT plains, KINK/CORNER/HAIRPIN turns)
 *    with typing-speed acceleration, idle deceleration, and cornering slip.
 * 2. Accessible 2D Pit Wall telemetry circuit + individual lanes (SVG race car logos moved strictly via
 *    transform: translateX, 60 fps lerp, never jumps backwards; multi-car shared pack frame + per-lane view).
 */
export function Track({
  trackProfile = null,
  participants = [],
  currentUserId = null,
  totalChars = 200,
  className = '',
}) {
  const reduced = useReducedMotion();
  const [prefer2D, setPrefer2D] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const carRefs = useRef(new Map());
  const packCarRefs = useRef(new Map());
  const lerpPosRef = useRef(new Map());

  const handleFallbackUnavailable = useCallback(() => setWebglFailed(true), []);

  const show3D = !reduced && !prefer2D && !webglFailed && typeof WebGLRenderingContext !== 'undefined';

  // 60 fps rAF interpolation for both single-frame pack strip & per-racer 2D lanes
  useEffect(() => {
    if (show3D) return undefined;
    let rafId = 0;
    const denom = Math.max(1, trackProfile?.totalChars || totalChars);

    const tick = () => {
      for (const p of participants) {
        const live = liveProgressMap.get(p.userId);
        const serverPct = Math.min(1, (live?.pos ?? p.pos ?? 0) / denom);
        const prev = lerpPosRef.current.get(p.userId) ?? 0;
        const target = Math.max(prev, serverPct);
        const next = Math.max(prev, prev + (target - prev) * 0.22);
        lerpPosRef.current.set(p.userId, next);

        const laneEl = carRefs.current.get(p.userId);
        if (laneEl) laneEl.style.transform = `translate3d(${(next * 100).toFixed(2)}%, 0, 0)`;
        const packEl = packCarRefs.current.get(p.userId);
        if (packEl) packEl.style.transform = `translate3d(${(next * 100).toFixed(2)}%, -50%, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [show3D, participants, trackProfile?.totalChars, totalChars]);

  return (
    <section aria-label="Race track" className={`flex flex-col gap-2 ${className}`}>
      <div className="flex items-center justify-between font-mono-label text-pending">
        <span>CIRCUIT TELEMETRY // {participants.length} CARS IN SESSION</span>
        {!reduced && !webglFailed && (
          <button
            type="button"
            onClick={() => setPrefer2D((v) => !v)}
            className="text-pending hover:text-accent"
          >
            {show3D ? 'Switch to 2D Ruler' : 'Switch to 3D Track'}
          </button>
        )}
      </div>

      {show3D ? (
        <Track3D
          trackProfile={trackProfile}
          participants={participants}
          currentUserId={currentUserId}
          totalChars={totalChars}
          onFallbackUnavailable={handleFallbackUnavailable}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {/* Shared Single-Frame Multi-Car Pack View */}
          {participants.length > 0 && (
            <div className="hairline-all relative overflow-hidden bg-surface px-3 py-2">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-pending">
                <span>LIVE PACK // ALL {participants.length} CARS IN ONE FRAME</span>
                <span className="text-accent">FINISH</span>
              </div>
              <div className="relative h-24 w-full overflow-hidden border border-hairline bg-bg/70">
                {/* Distance sector quarter ticks */}
                {[25, 50, 75].map((pct) => (
                  <div
                    key={pct}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 border-l border-hairline"
                    style={{ left: `${pct}%` }}
                  />
                ))}
                {/* Checkered finish line */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-8 w-1 border-l-2 border-dashed border-accent/80"
                />
                {participants.map((p, idx) => {
                  const isYou = p.userId === currentUserId;
                  const identity = getCarIdentity(p.userId, isYou);
                  const rowTop =
                    participants.length === 1
                      ? 42
                      : 10 + (idx / Math.max(1, participants.length - 1)) * 66;
                  const shortTag = p.username.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'DRV';

                  return (
                    <div
                      key={`pack-${p.userId}`}
                      ref={(el) => {
                        if (el) packCarRefs.current.set(p.userId, el);
                        else packCarRefs.current.delete(p.userId);
                      }}
                      style={{ top: `${rowTop}%` }}
                      className={`absolute left-1 right-9 -translate-y-1/2 will-change-transform ${
                        p.connected === false ? 'opacity-45 grayscale' : ''
                      }`}
                    >
                      <div className="inline-flex items-center gap-1">
                        <CarLogo2D
                          primary={identity.primary}
                          stripe={identity.stripe}
                          isGhost={p.isGhost}
                          compact
                        />
                        <span
                          className={`px-1 font-mono text-[9px] font-bold tracking-wider ${
                            isYou ? 'bg-accent text-accent-ink' : 'bg-bg/90 text-correct'
                          }`}
                        >
                          {isYou ? 'YOU' : shortTag}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Individual Driver Telemetry Lanes */}
          <div className="hairline-all relative bg-surface/60 px-3 py-2">
            {/* Finish line marker */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-6 w-[3px] border-l border-dashed border-accent/70"
            />
            <div className="flex flex-col">
              {participants.map((p) => {
                const isYou = p.userId === currentUserId;
                const identity = getCarIdentity(p.userId, isYou);
                const disconnected = p.connected === false;
                const drainPct =
                  disconnected && p.disconnectedAt
                    ? Math.max(
                        0,
                        Math.min(100, ((15_000 - (Date.now() - p.disconnectedAt)) / 15_000) * 100)
                      )
                    : 0;

                return (
                  <div
                    key={p.userId}
                    className={`hairline-b relative flex h-11 items-center justify-between gap-3 px-2 ${
                      isYou ? 'border-l-2 border-l-accent bg-surface-elev/80' : ''
                    } ${disconnected ? 'opacity-50 grayscale' : ''}`}
                  >
                    {/* Driver label + connection dot */}
                    <div className="z-10 flex w-44 shrink-0 items-center gap-2 font-mono text-xs">
                      <span
                        title={disconnected ? 'Disconnected' : 'Connected'}
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          p.isGhost ? 'bg-pending' : disconnected ? 'bg-error' : 'bg-ok'
                        }`}
                      />
                      <span className="font-tabular text-[10px] text-pending">#{identity.number}</span>
                      <span className={`truncate ${isYou ? 'font-bold text-accent' : 'text-correct'}`}>
                        {p.username}
                      </span>
                      {p.isGhost && (
                        <span className="border border-hairline px-1 text-[9px] uppercase text-pending">
                          GHOST
                        </span>
                      )}
                      {disconnected && (
                        <span className="text-[9px] uppercase text-error">LINK LOST</span>
                      )}
                    </div>

                    {/* Tick ruler lane + SVG racing car logo */}
                    <div className="relative flex-1 overflow-hidden pr-9">
                      <div
                        aria-hidden="true"
                        className="h-px w-full"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(to right, var(--color-hairline-strong) 0 1px, transparent 1px 18px)',
                        }}
                      />
                      <div
                        ref={(el) => {
                          if (el) carRefs.current.set(p.userId, el);
                          else carRefs.current.delete(p.userId);
                        }}
                        className="absolute inset-y-0 left-0 right-9 flex items-center will-change-transform"
                      >
                        <CarLogo2D
                          primary={identity.primary}
                          stripe={identity.stripe}
                          isGhost={p.isGhost}
                        />
                      </div>
                    </div>

                    {disconnected && (
                      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-hairline">
                        <div className="h-full bg-error" style={{ width: `${drainPct}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
