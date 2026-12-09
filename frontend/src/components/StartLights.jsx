import { useEffect, useState } from 'react';
import { copy } from '../copy.js';
import { pitAudio } from '../engine/sound.js';

/**
 * StartLights — 5-lamp F1 start gantry.
 * Lamps illuminate left-to-right 1 per second during the 5 s countdown against `startAt - serverNow()`.
 * All 5 lamps go dark simultaneously at GO (`serverNow() >= startAt`).
 * Driven by requestAnimationFrame reading timestamps (never counting setInterval ticks).
 * Zero flashing or strobing.
 *
 * @param {{
 *   startAt: number | null,
 *   serverNow: () => number,
 *   clockReady?: boolean,
 *   rtt?: number,
 *   onGo?: () => void,
 * }} props
 */
export function StartLights({ startAt, serverNow, clockReady = true, rtt = 0, onGo }) {
  const [phase, setPhase] = useState({ litCount: 0, secondsLeft: 5, isGo: false });

  useEffect(() => {
    if (!startAt) return undefined;
    let rafId = 0;
    let firedGo = false;

    const tick = () => {
      const remainingMs = startAt - serverNow();
      if (remainingMs <= 0) {
        setPhase({ litCount: 0, secondsLeft: 0, isGo: true });
        if (!firedGo) {
          firedGo = true;
          pitAudio.playCountdownBeep(true);
          onGo?.();
        }
        return;
      }

      const secsCeil = Math.min(5, Math.max(1, Math.ceil(remainingMs / 1000)));
      // 5s left -> 1 light, 4s -> 2, 3s -> 3, 2s -> 4, 1s -> 5
      const litCount = Math.min(5, Math.max(1, 6 - secsCeil));
      setPhase((prev) => {
        if (prev.litCount === litCount && prev.secondsLeft === secsCeil && !prev.isGo) {
          return prev;
        }
        if (prev.litCount !== litCount) {
          pitAudio.playCountdownBeep(false);
        }
        return { litCount, secondsLeft: secsCeil, isGo: false };
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [startAt, serverNow, onGo]);

  const showSyncing = !clockReady && (!startAt || startAt - serverNow() > 1000);

  return (
    <div className="flex flex-col items-center gap-6" aria-live="polite">
      <div className="font-mono-label text-pending">
        {showSyncing ? `${copy.status.syncingClock} (${rtt}ms RTT)` : copy.status.lightsOutIn}
      </div>

      {/* Gantry bar with 5 light pods */}
      <div
        role="img"
        aria-label={
          phase.isGo
            ? 'Lights out. Go!'
            : `${phase.litCount} of 5 start lights illuminated, ${phase.secondsLeft} seconds`
        }
        className="hairline-all flex items-center gap-4 bg-surface px-6 py-4 sm:gap-6 sm:px-8"
      >
        {[1, 2, 3, 4, 5].map((idx) => {
          const lit = !phase.isGo && idx <= phase.litCount;
          return (
            <div key={idx} className="flex flex-col items-center gap-2">
              <div className="h-3 w-[2px] bg-hairline-strong" />
              <div
                data-testid={`start-light-${idx}`}
                data-lit={lit ? 'true' : 'false'}
                className={`h-8 w-8 border sm:h-10 sm:w-10 ${
                  lit
                    ? 'border-error bg-error'
                    : 'border-hairline-strong bg-bg'
                }`}
              />
            </div>
          );
        })}
      </div>

      <div className="font-display-hero text-[120px] leading-none text-correct sm:text-[168px]">
        {phase.isGo ? 'GO' : phase.secondsLeft}
      </div>
    </div>
  );
}
