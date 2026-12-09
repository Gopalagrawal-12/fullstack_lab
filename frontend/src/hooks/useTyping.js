import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyKey, countBufferErrors, createEngine, getCorrectPrefixLength } from '../engine/typingEngine.js';
import { computeBreakdown, computeRollingWpm } from '../engine/scoring.js';
import { KeystrokeBatcher } from '../engine/batcher.js';
import { copy } from '../copy.js';
import { useToastStore } from '../stores/toastStore.js';

/**
 * High-frequency typing hook keeping hot-path state in a mutable ref outside React state.
 * React receives only a 100ms-throttled HUD snapshot ({ wpm, accuracy, progress, errorCount, finished, focused }).
 * Character DOM spans and the caret element are updated imperatively for zero input lag at 200+ WPM.
 */
export function useTyping({
  text,
  mode = 'QUOTES',
  stopOnError = true,
  enabled = false,
  localStartPerf = 0,
  onSendBatch,
  onSendSignal,
  onKeyFeedback,
  onProgressTick,
  onFinish,
}) {
  const pushToast = useToastStore((s) => s.push);
  const engineRef = useRef(createEngine(text, { mode, stopOnError }));
  const batcherRef = useRef(null);
  const pasteSentRef = useRef(false);
  const imeSentRef = useRef(false);
  const focusedRef = useRef(false);

  const [hud, setHud] = useState({
    wpm: 0,
    rollingWpm: 0,
    accuracy: 100,
    progress: 0,
    cursor: 0,
    hasError: false,
    finished: false,
    focused: false,
  });
  const lastHudRef = useRef(hud);

  // Keep latest callbacks in refs to avoid re-creating timers/handlers when parents re-render
  const cbRef = useRef({ onSendBatch, onSendSignal, onKeyFeedback, onProgressTick, onFinish });
  cbRef.current = { onSendBatch, onSendSignal, onKeyFeedback, onProgressTick, onFinish };

  // Reset when text/mode/stopOnError changes
  useEffect(() => {
    engineRef.current = createEngine(text, { mode, stopOnError });
    pasteSentRef.current = false;
    imeSentRef.current = false;
    setHud({
      wpm: 0,
      rollingWpm: 0,
      accuracy: 100,
      progress: 0,
      cursor: 0,
      hasError: false,
      finished: false,
      focused: focusedRef.current,
    });
  }, [text, mode, stopOnError]);

  // Setup batcher while active
  useEffect(() => {
    if (!enabled || !text) return undefined;
    const batcher = new KeystrokeBatcher(async (batch) => cbRef.current.onSendBatch?.(batch));
    batcher.start();
    batcherRef.current = batcher;
    return () => {
      batcher.stop();
      batcherRef.current = null;
    };
  }, [enabled, text]);

  const syncHudSnapshot = useCallback(() => {
    const st = engineRef.current;
    const nowT = Math.max(100, performance.now() - localStartPerf);
    const bd = computeBreakdown(st, st.finished ? st.finishT : nowT);
    const rollingWpm = computeRollingWpm(st.correctTimestamps, st.finished ? st.finishT : nowT, 2000);
    const prefix = getCorrectPrefixLength(st);
    const total = Math.max(1, st.text.length);
    const hasErr = countBufferErrors(st) > 0;
    const prog = Math.round((prefix / total) * 1000) / 1000;
    const prev = lastHudRef.current;

    if (
      prev.wpm !== bd.displayWpm ||
      prev.accuracy !== bd.accuracy ||
      prev.progress !== prog ||
      prev.cursor !== st.typed.length ||
      prev.hasError !== hasErr ||
      prev.finished !== st.finished ||
      prev.focused !== focusedRef.current
    ) {
      const nextHud = {
        wpm: bd.displayWpm,
        rollingWpm: Math.round(rollingWpm),
        accuracy: bd.accuracy,
        progress: prog,
        cursor: st.typed.length,
        hasError: hasErr,
        finished: st.finished,
        focused: focusedRef.current,
      };
      lastHudRef.current = nextHud;
      setHud(nextHud);
    }
    cbRef.current.onProgressTick?.({
      pos: prefix,
      totalChars: st.text.length,
      rollingWpm,
      hasError: hasErr,
      lastKeyAt: st.lastKeyMs,
      finished: st.finished,
    });
  }, [localStartPerf]);

  // Throttled 250 ms HUD refresh while running so rolling speed decays cleanly without React render storms
  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => {
      if (!engineRef.current.finished) {
        syncHudSnapshot();
      }
    }, 250);
    return () => clearInterval(id);
  }, [enabled, syncHudSnapshot]);

  const computeRelativeT = useCallback(
    (event) => {
      const perfNow = performance.now();
      const stamp =
        typeof event?.timeStamp === 'number' &&
        event.timeStamp > 0 &&
        Math.abs(event.timeStamp - perfNow) < 5000
          ? event.timeStamp
          : perfNow;
      return Math.max(0, stamp - localStartPerf);
    },
    [localStartPerf]
  );

  const handleKeyDown = useCallback(
    (event, onVisualUpdate) => {
      if (!enabled || engineRef.current.finished) return;

      // Block Ctrl+V paste shortcuts before dispatch
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        event.preventDefault();
        pushToast(copy.toasts.pasteFoul, 'warn');
        if (!pasteSentRef.current) {
          pasteSentRef.current = true;
          cbRef.current.onSendSignal?.({ type: 'paste', t: Math.round(computeRelativeT(event)) });
        }
        return;
      }

      // Ignore Tab, Ctrl/Alt/Meta combos, arrows, dead keys
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Tab' || event.key === 'Dead' || event.key === 'Process') return;

      let mappedKey = null;
      if (event.key === 'Backspace') {
        mappedKey = 'Backspace';
      } else if (event.key === 'Enter') {
        if (engineRef.current.mode === 'CODE') mappedKey = '\n';
        else return;
      } else if (event.key.length === 1) {
        mappedKey = event.key;
      } else {
        return;
      }

      event.preventDefault();

      const t = computeRelativeT(event);
      const prevLen = engineRef.current.typed.length;
      const result = applyKey(engineRef.current, mappedKey, t);

      if (!result.accepted) {
        if (result.reason === 'STOP_ON_ERROR') {
          cbRef.current.onKeyFeedback?.('error');
        }
        return;
      }

      batcherRef.current?.enqueue(mappedKey, t);
      cbRef.current.onKeyFeedback?.(result.correct === false ? 'error' : 'tick');
      onVisualUpdate?.(engineRef.current, prevLen);

      if (result.finished) {
        batcherRef.current?.flush(true);
        syncHudSnapshot();
        cbRef.current.onFinish?.(computeBreakdown(engineRef.current));
      } else {
        // Immediate progress callback for 3D car throttle without forcing full React re-render
        const st = engineRef.current;
        const prefix = getCorrectPrefixLength(st);
        const rolling = computeRollingWpm(st.correctTimestamps, t, 2000);
        cbRef.current.onProgressTick?.({
          pos: prefix,
          totalChars: st.text.length,
          rollingWpm: rolling,
          hasError: countBufferErrors(st) > 0,
          lastKeyAt: t,
          finished: false,
        });
      }
    },
    [enabled, computeRelativeT, pushToast, syncHudSnapshot]
  );

  const handlePasteBlocked = useCallback(
    (event) => {
      event.preventDefault();
      if (!enabled) return;
      pushToast(copy.toasts.pasteFoul, 'warn');
      if (!pasteSentRef.current) {
        pasteSentRef.current = true;
        cbRef.current.onSendSignal?.({ type: 'paste', t: Math.round(computeRelativeT(event)) });
      }
    },
    [enabled, pushToast, computeRelativeT]
  );

  const handleCompositionStart = useCallback(
    (event) => {
      if (!enabled) return;
      event.preventDefault?.();
      pushToast(copy.toasts.imeBlocked, 'warn');
      if (!imeSentRef.current) {
        imeSentRef.current = true;
        cbRef.current.onSendSignal?.({ type: 'ime', t: Math.round(computeRelativeT(event)) });
      }
    },
    [enabled, pushToast, computeRelativeT]
  );

  const handleFocusChange = useCallback(
    (isFocused) => {
      focusedRef.current = isFocused;
      setHud((prev) => {
        const next = { ...prev, focused: isFocused };
        lastHudRef.current = next;
        return next;
      });
      if (enabled && !engineRef.current.finished) {
        const t = Math.max(0, Math.round(performance.now() - localStartPerf));
        cbRef.current.onSendSignal?.({ type: isFocused ? 'focus' : 'blur', t });
      }
    },
    [enabled, localStartPerf]
  );

  const acknowledgeSeq = useCallback((seq) => {
    batcherRef.current?.acknowledge(seq);
  }, []);

  const resendUnacked = useCallback((seq) => {
    return batcherRef.current?.resendUnacked(seq) ?? 0;
  }, []);

  return useMemo(
    () => ({
      engineRef,
      hud,
      handleKeyDown,
      handlePasteBlocked,
      handleCompositionStart,
      handleFocusChange,
      acknowledgeSeq,
      resendUnacked,
    }),
    [
      hud,
      handleKeyDown,
      handlePasteBlocked,
      handleCompositionStart,
      handleFocusChange,
      acknowledgeSeq,
      resendUnacked,
    ]
  );
}
