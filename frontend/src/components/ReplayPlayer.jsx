import { useEffect, useMemo, useState } from 'react';
import { buildReplayTimeline, evaluateReplayAt } from '../engine/replay.js';
import { PauseGlyph, PlayGlyph } from './glyphs/index.jsx';
import { UnderlineTabs } from './ModeDial.jsx';

const SPEEDS = [
  { value: '0.5', label: '0.5x' },
  { value: '1', label: '1x' },
  { value: '2', label: '2x' },
  { value: '4', label: '4x' },
];

/**
 * ReplayPlayer — Deterministic local keystroke replay using engine/replay.js.
 * Displays reconstructed text + caret, inter-key interval comb trace, and per-second WPM.
 */
export function ReplayPlayer({ text = '', keys = [], mode = 'QUOTES', stopOnError = true }) {
  const timeline = useMemo(
    () => buildReplayTimeline(text, keys, mode, stopOnError),
    [text, keys, mode, stopOnError]
  );

  const [cursorMs, setCursorMs] = useState(timeline.totalDurationMs || 0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('1');

  useEffect(() => {
    setCursorMs(0);
    setPlaying(false);
  }, [text, keys]);

  useEffect(() => {
    if (!playing) return undefined;
    let rafId = 0;
    let last = performance.now();
    const mult = Number(speed) || 1;

    const tick = (now) => {
      const dt = (now - last) * mult;
      last = now;
      setCursorMs((prev) => {
        const next = prev + dt;
        if (next >= timeline.totalDurationMs) {
          setPlaying(false);
          return timeline.totalDurationMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, timeline.totalDurationMs]);

  const snap = useMemo(
    () => evaluateReplayAt(text, keys, cursorMs, mode, stopOnError),
    [text, keys, cursorMs, mode, stopOnError]
  );

  const maxInterval = Math.max(250, ...timeline.events.map((e) => e.interval || 0));

  return (
    <div className="hairline-all flex flex-col gap-5 bg-surface p-5">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={playing ? 'Pause replay' : 'Play replay'}
            onClick={() => {
              if (!playing && cursorMs >= timeline.totalDurationMs) setCursorMs(0);
              setPlaying((p) => !p);
            }}
            className="notch-sm flex items-center gap-2 bg-accent px-4 py-1.5 font-mono text-xs font-bold uppercase text-accent-ink"
          >
            {playing ? <PauseGlyph size={14} /> : <PlayGlyph size={14} />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <span className="font-tabular font-mono text-xs text-correct">
            {(cursorMs / 1000).toFixed(2)}s / {(timeline.totalDurationMs / 1000).toFixed(2)}s
          </span>
        </div>

        <UnderlineTabs label="Replay speed" options={SPEEDS} value={speed} onChange={setSpeed} />
      </div>

      {/* Scrub slider */}
      <input
        type="range"
        aria-label="Replay timeline scrubber"
        min={0}
        max={Math.max(100, timeline.totalDurationMs)}
        value={Math.min(cursorMs, Math.max(100, timeline.totalDurationMs))}
        onChange={(e) => {
          setPlaying(false);
          setCursorMs(Number(e.target.value));
        }}
        className="w-full accent-accent"
      />

      {/* Reconstructed text */}
      <div className="typing-no-ligatures hairline-all max-h-40 overflow-y-auto bg-bg p-4 text-base leading-relaxed">
        {Array.from(text).map((ch, idx) => {
          const typedChar = snap.state.typed[idx];
          const isCaret = idx === snap.state.typed.length;
          const cls =
            typedChar === undefined
              ? 'text-pending'
              : typedChar === ch
                ? 'text-correct'
                : 'text-error underline';
          return (
            <span
              key={idx}
              className={`${cls} ${isCaret ? 'border-l-2 border-accent' : ''}`}
            >
              {ch}
            </span>
          );
        })}
      </div>

      {/* Live metrics + Inter-key interval comb trace */}
      <div className="grid gap-4 sm:grid-cols-12">
        <div className="flex flex-col justify-between gap-2 font-mono text-xs sm:col-span-4">
          <div>
            <span className="text-pending">REPLAY WPM</span>
            <div className="font-display-hero text-5xl text-accent">{snap.breakdown.displayWpm}</div>
          </div>
          <div className="text-pending">
            ACC: <strong className="text-correct">{snap.breakdown.accuracy}%</strong> · STD:{' '}
            <strong className="text-correct">{snap.breakdown.intervalStdMs}ms</strong>
          </div>
        </div>

        <div className="sm:col-span-8">
          <span className="font-mono-label mb-1 block text-pending">
            INTER-KEY INTERVAL TRACE (FLAT COMB = BOT RISK)
          </span>
          <svg
            viewBox="0 0 420 72"
            className="hairline-all h-20 w-full bg-bg"
            role="img"
            aria-label="Inter-key interval trace"
          >
            {timeline.events.map((ev, i) => {
              const x =
                timeline.events.length <= 1
                  ? 4
                  : (i / (timeline.events.length - 1)) * 412 + 4;
              const h = Math.min(64, (ev.interval / maxInterval) * 60);
              const active = ev.t <= cursorMs;
              return (
                <line
                  key={i}
                  x1={x}
                  y1={68}
                  x2={x}
                  y2={68 - h}
                  stroke={
                    !active
                      ? 'var(--color-hairline)'
                      : ev.correct === false
                        ? 'var(--color-error)'
                        : 'var(--color-accent)'
                  }
                  strokeWidth="1.5"
                />
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
