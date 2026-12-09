import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { copy } from '../copy.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';

/**
 * Split text into display lines preserving exact character indices.
 * Wraps cleanly at word boundaries (~56 chars) or explicit '\n' in CODE mode.
 */
function buildLineLayout(text, maxCols = 58) {
  const lines = [];
  let lineStart = 0;

  while (lineStart < text.length) {
    const newlineIdx = text.indexOf('\n', lineStart);
    if (newlineIdx !== -1 && newlineIdx - lineStart <= maxCols) {
      lines.push({ start: lineStart, end: newlineIdx + 1 });
      lineStart = newlineIdx + 1;
      continue;
    }

    if (text.length - lineStart <= maxCols) {
      lines.push({ start: lineStart, end: text.length });
      break;
    }

    let splitAt = lineStart + maxCols;
    const lastSpace = text.lastIndexOf(' ', splitAt);
    if (lastSpace > lineStart + 12) {
      splitAt = lastSpace + 1;
    }
    lines.push({ start: lineStart, end: splitAt });
    lineStart = splitAt;
  }

  if (lines.length === 0) lines.push({ start: 0, end: 0 });
  return lines;
}

const TypingLines = memo(function TypingLines({ text, lines, spanRefs }) {
  return (
    <>
      {lines.map((line, lineIdx) => (
        <div
          key={lineIdx}
          data-line={lineIdx}
          className="typing-no-ligatures whitespace-pre leading-[1.65]"
        >
          {Array.from({ length: line.end - line.start }).map((_, offset) => {
            const idx = line.start + offset;
            const ch = text[idx];
            const displayChar = ch === '\n' ? '↵' : ch;
            return (
              <span
                key={idx}
                ref={(el) => {
                  spanRefs.current[idx] = el;
                }}
                data-idx={idx}
                className="text-pending"
              >
                {displayChar}
              </span>
            );
          })}
        </div>
      ))}
    </>
  );
});

/**
 * TypingBay — Calm cockpit typing surface.
 * - 3 visible lines, auto-scrolls by whole line via CSS transform
 * - Ligatures disabled, tabular mono at user font size (18-30px)
 * - Single absolutely positioned accent caret moved via transform
 * - Imperatively updates only affected character spans for 0-lag typing at 200+ WPM
 */
export function TypingBay({
  text,
  mode = 'QUOTES',
  enabled = false,
  hud,
  engineRef,
  onKeyDown,
  onPasteBlocked,
  onCompositionStart,
  onFocusChange,
  autoFocus = true,
  className = '',
}) {
  const reduced = useReducedMotion();
  const inputRef = useRef(null);
  const viewportRef = useRef(null);
  const trackRef = useRef(null);
  const caretRef = useRef(null);
  const spanRefs = useRef([]);
  const lastRenderedCursor = useRef(0);

  const lines = useMemo(() => buildLineLayout(text, mode === 'CODE' ? 62 : 56), [text, mode]);

  const findLineForIndex = useCallback(
    (idx) => {
      for (let i = 0; i < lines.length; i += 1) {
        if (idx >= lines[i].start && idx < lines[i].end) return i;
      }
      return Math.max(0, lines.length - 1);
    },
    [lines]
  );

  const positionCaretAndScroll = useCallback(
    (cursorIdx) => {
      const track = trackRef.current;
      const caret = caretRef.current;
      if (!track || !caret) return;

      const lineIdx = findLineForIndex(Math.min(cursorIdx, Math.max(0, text.length - 1)));
      const lineEl = track.querySelector(`[data-line="${lineIdx}"]`);
      const lineHeight = lineEl?.offsetHeight || 38;

      // Scroll smoothly by whole lines keeping active line in row 0 or row 1
      const scrollLines = Math.max(0, Math.min(Math.max(0, lines.length - 3), lineIdx - 1));
      track.style.transform = `translate3d(0, -${scrollLines * lineHeight}px, 0)`;

      const targetSpan =
        spanRefs.current[cursorIdx] || spanRefs.current[Math.max(0, text.length - 1)];
      if (targetSpan) {
        const x =
          cursorIdx >= text.length
            ? targetSpan.offsetLeft + targetSpan.offsetWidth
            : targetSpan.offsetLeft;
        const y = targetSpan.offsetTop;
        caret.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        caret.style.height = `${Math.max(20, targetSpan.offsetHeight || 28)}px`;
      } else {
        caret.style.transform = 'translate3d(0px, 0px, 0)';
      }
    },
    [findLineForIndex, lines.length, text.length]
  );

  // Reset span classes on new text
  useLayoutEffect(() => {
    spanRefs.current = spanRefs.current.slice(0, text.length);
    for (let i = 0; i < text.length; i += 1) {
      const el = spanRefs.current[i];
      if (el) el.className = 'text-pending';
    }
    lastRenderedCursor.current = 0;
    positionCaretAndScroll(0);
  }, [text, positionCaretAndScroll]);

  useEffect(() => {
    if (enabled && autoFocus) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [enabled, autoFocus]);

  const applyVisualDelta = useCallback(
    (state, prevLen) => {
      const currLen = state.typed.length;
      const from = Math.max(0, Math.min(prevLen, currLen) - 1);
      const to = Math.min(text.length - 1, Math.max(prevLen, currLen));

      for (let i = from; i <= to; i += 1) {
        const el = spanRefs.current[i];
        if (!el) continue;
        if (i >= currLen) {
          el.className = 'text-pending';
        } else if (state.typed[i] === state.text[i]) {
          el.className = 'text-correct';
        } else {
          el.className = 'text-error underline decoration-2 underline-offset-4';
        }
      }

      lastRenderedCursor.current = currLen;
      positionCaretAndScroll(currLen);
    },
    [text.length, positionCaretAndScroll]
  );

  // Keep caret synced when engine resets externally
  useEffect(() => {
    if (engineRef?.current && hud.cursor === 0 && lastRenderedCursor.current !== 0) {
      applyVisualDelta(engineRef.current, lastRenderedCursor.current);
    }
  }, [hud.cursor, engineRef, applyVisualDelta]);

  const focusInput = () => {
    inputRef.current?.focus({ preventScroll: true });
  };

  const progressPct = Math.round((hud?.progress || 0) * 100);

  return (
    <div
      onClick={focusInput}
      className={`notch-lg pit-corner-reticle relative border border-hairline bg-surface p-6 sm:p-8 ${className}`}
    >
      {/* Hidden input capturing real keystrokes */}
      <input
        ref={inputRef}
        type="text"
        aria-label="Typing input"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        disabled={!enabled}
        value=""
        onChange={() => {}}
        onKeyDown={(e) => onKeyDown?.(e, applyVisualDelta)}
        onPaste={onPasteBlocked}
        onDrop={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        onCompositionStart={onCompositionStart}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        className="sr-only"
      />

      {/* 3-line fixed cockpit viewport */}
      <div
        ref={viewportRef}
        className="relative overflow-hidden"
        style={{
          fontSize: 'var(--typing-font-size)',
          height: 'calc(var(--typing-font-size) * 1.65 * 3)',
        }}
      >
        <div
          ref={trackRef}
          className={reduced ? '' : 'transition-transform duration-150 ease-out'}
        >
          <span
            ref={caretRef}
            aria-hidden="true"
            className={`pointer-events-none absolute left-0 top-0 w-[2px] bg-accent ${
              reduced ? '' : 'transition-transform duration-[70ms] ease-out'
            }`}
          />
          <TypingLines text={text} lines={lines} spanRefs={spanRefs} />
        </div>

        {enabled && !hud?.focused && !hud?.finished && (
          <div className="absolute inset-0 flex items-center justify-center bg-bg/75">
            <span className="hairline-all bg-surface px-4 py-2 font-mono-label text-accent">
              {copy.status.clickToFocus}
            </span>
          </div>
        )}
      </div>

      {/* Thin progress hairline + live small mono WPM */}
      <div className="mt-6">
        <div className="relative h-[2px] w-full bg-hairline">
          <div
            className="h-full bg-accent transition-[width] duration-100"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-pending">
          <div className="font-tabular flex items-center gap-4">
            <span>
              <strong className="text-correct">{hud?.wpm ?? 0}</strong> WPM
            </span>
            <span>{hud?.accuracy ?? 100}% ACC</span>
            {hud?.wpm >= 85 && !hud?.hasError && (
              <span className="border border-drs/70 bg-drs/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-drs">
                DRS ACTIVE
              </span>
            )}
            {hud?.hasError && (
              <span className="border-l-2 border-error pl-2 text-[11px] font-bold uppercase text-error">
                BRAKE // BACKSPACE TO CLEAR
              </span>
            )}
          </div>
          <span className="font-tabular uppercase tracking-widest">
            {progressPct}%
          </span>
        </div>
      </div>

      <span className="sr-only" aria-live="polite">
        {hud?.finished ? 'Lap finished.' : ''}
      </span>
    </div>
  );
}
