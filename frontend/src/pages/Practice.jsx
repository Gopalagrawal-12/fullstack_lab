import { useCallback, useEffect, useMemo, useState } from 'react';
import { textsApi } from '../api/endpoints/index.js';
import { config } from '../config.js';
import { copy, getErrorCopy } from '../copy.js';
import { SOCKET_EVENTS } from '../realtime/events.js';
import { emitWithAck, getSocket } from '../realtime/socket.js';
import { normalizers } from '../realtime/normalizers.js';
import { useRoomEvents } from '../realtime/useRoomEvents.js';
import { useTyping } from '../hooks/useTyping.js';
import { TypingBay } from '../components/TypingBay.jsx';
import { StartLights } from '../components/StartLights.jsx';
import { ModeDial, UnderlineTabs } from '../components/ModeDial.jsx';
import { PitInput } from '../components/ui/PitInput.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorState } from '../components/ErrorState.jsx';
import { VerifiedSeal } from '../components/VerifiedSeal.jsx';
import { Track } from '../components/Track.jsx';
import { buildTrackProfile } from '../engine/trackProfile.js';
import { liveProgressMap, useRaceStore } from '../stores/raceStore.js';
import { useRoomStore } from '../stores/roomStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { pitAudio } from '../engine/sound.js';
import { GhostGlyph, KeyboardGlyph, ReplayGlyph } from '../components/glyphs/index.jsx';
import { useToastStore } from '../stores/toastStore.js';

const MODE_OPTS = config.modes.map((m) => ({ value: m, label: config.modeLabels[m] }));
const DIFFICULTY_OPTS = [
  { value: '', label: 'All' },
  { value: 'EASY', label: 'Easy' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HARD', label: 'Hard' },
];
const GHOST_OPTS = [
  { value: 'none', label: 'No ghost' },
  { value: 'best', label: 'My best' },
  { value: 'top', label: 'Top run' },
];
const GHOST_HINTS = {
  none: 'Solo clean run — counts toward your 10-race leaderboard qualifier.',
  best: 'Pits a live shadow car against your personal best on this text (or 62 WPM pace bot).',
  top: 'Races head-to-head against the server course record ghost.',
};

export default function Practice() {
  const pushToast = useToastStore((s) => s.push);
  const user = useAuthStore((s) => s.user);
  const room = useRoomStore((s) => s.room);
  const finalResults = useRaceStore((s) => s.finalResults);
  const playerId = user?.id || 'practice-driver';

  // Selection filters
  const [mode, setMode] = useState('QUOTES');
  const [difficulty, setDifficulty] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [ghostSource, setGhostSource] = useState('none');
  const [stopOnError, setStopOnError] = useState(true);

  const [textsState, setTextsState] = useState({ loading: true, items: [], totalPages: 1, error: null });
  const [selectedTextId, setSelectedTextId] = useState(null);

  const { clock } = useRoomEvents();

  // Active practice session
  const [session, setSession] = useState(null);
  const [countdownAt, setCountdownAt] = useState(null);
  const [result, setResult] = useState(null);
  const [starting, setStarting] = useState(false);
  const [goReady, setGoReady] = useState(true);

  const loadTexts = useCallback(async () => {
    setTextsState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await textsApi.list({ mode, difficulty, search, page, limit: 10 });
      const items = res?.items || res?.texts || (Array.isArray(res) ? res : []);
      setTextsState({
        loading: false,
        items,
        totalPages: res?.totalPages || 1,
        error: null,
      });
      if (items.length > 0 && !selectedTextId) {
        setSelectedTextId(items[0].id);
      }
    } catch (err) {
      setTextsState({ loading: false, items: [], totalPages: 1, error: err });
    }
  }, [mode, difficulty, search, page, selectedTextId]);

  useEffect(() => {
    loadTexts();
  }, [loadTexts]);

  const startPractice = useCallback(
    async (textId = selectedTextId) => {
      if (!textId) return;
      setStarting(true);
      setResult(null);
      setCountdownAt(null);
      useRaceStore.getState().resetRace();
      liveProgressMap.delete(playerId);
      const res = await emitWithAck(SOCKET_EVENTS.PRACTICE_START, {
        textId,
        mode,
        ghost: ghostSource,
        stopOnError,
      });
      setStarting(false);

      if (!res.ok) {
        pushToast(getErrorCopy(res.error?.code, res.error?.message), 'error');
        return;
      }

      const data = res.data || {};
      if (data.text) {
        setGoReady(true);
        setCountdownAt(null);
        setSession({
          raceId: data.raceId,
          text: data.text,
          mode: data.mode || mode,
          trackProfile: data.trackProfile || buildTrackProfile(data.text, data.mode || mode),
          stopOnError: data.stopOnError ?? stopOnError,
          localStartPerf: performance.now(),
          textId,
        });
      } else if (data.startAt) {
        setGoReady(false);
        setCountdownAt(data.startAt);
      }
    },
    [selectedTextId, ghostSource, stopOnError, mode, playerId, pushToast]
  );

  // Listen for practice race:start and race:result delivered over socket
  useEffect(() => {
    const sock = getSocket();
    let releaseTimer = null;
    const onCountdown = (raw) => {
      const parsed = normalizers.countdown(raw);
      if (parsed.success) {
        setCountdownAt(parsed.data.startAt);
        setGoReady(false);
      }
    };
    const onStart = (raw) => {
      const parsed = normalizers.raceStart(raw);
      if (!parsed.success) return;
      const d = parsed.data;
      const waitMs = Math.max(0, d.startAt - clock.serverNow());
      const startPerf = performance.now() + waitMs;
      setCountdownAt(d.startAt);
      setGoReady(waitMs <= 16);
      if (releaseTimer) clearTimeout(releaseTimer);
      if (waitMs > 16) {
        releaseTimer = setTimeout(() => {
          setGoReady(true);
          setCountdownAt(null);
        }, waitMs);
      } else {
        setCountdownAt(null);
      }
      setSession((prev) => ({
        raceId: d.raceId,
        text: d.text,
        mode: d.mode || mode,
        trackProfile: d.trackProfile || buildTrackProfile(d.text, d.mode || mode),
        stopOnError: d.stopOnError ?? stopOnError,
        localStartPerf: startPerf,
        textId: prev?.textId || selectedTextId,
        ghostMeta: d.ghost || null,
      }));
    };
    const onResult = (raw) => {
      const parsed = normalizers.raceResult(raw);
      if (parsed.success) setResult(parsed.data);
    };
    sock.on(SOCKET_EVENTS.RACE_COUNTDOWN, onCountdown);
    sock.on(SOCKET_EVENTS.RACE_START, onStart);
    sock.on(SOCKET_EVENTS.RACE_RESULT, onResult);
    return () => {
      if (releaseTimer) clearTimeout(releaseTimer);
      sock.off(SOCKET_EVENTS.RACE_COUNTDOWN, onCountdown);
      sock.off(SOCKET_EVENTS.RACE_START, onStart);
      sock.off(SOCKET_EVENTS.RACE_RESULT, onResult);
    };
  }, [clock, mode, stopOnError, selectedTextId]);

  const sendBatch = useCallback(
    async (batch) => {
      if (!session?.raceId) return undefined;
      const res = await emitWithAck(SOCKET_EVENTS.RACE_KEYS, {
        raceId: session.raceId,
        ...batch,
      });
      return res.ok ? res.data : undefined;
    },
    [session?.raceId]
  );

  const sendSignal = useCallback(
    (sig) => {
      if (!session?.raceId) return;
      getSocket().emit(SOCKET_EVENTS.RACE_SIGNAL, { raceId: session.raceId, ...sig });
    },
    [session?.raceId]
  );

  const typing = useTyping({
    text: session?.text || '',
    mode: session?.mode || mode,
    stopOnError: session?.stopOnError ?? stopOnError,
    enabled: Boolean(session?.text) && goReady && !result,
    localStartPerf: session?.localStartPerf || 0,
    onSendBatch: sendBatch,
    onSendSignal: sendSignal,
    onKeyFeedback: (kind) => {
      if (kind === 'error') pitAudio.playErrorThud();
      else pitAudio.playKeyTick();
    },
    onProgressTick: (tick) => {
      liveProgressMap.set(playerId, {
        userId: playerId,
        pos: tick.pos,
        wpm: Math.round(tick.rollingWpm),
        rollingWpm: tick.rollingWpm,
        hasError: tick.hasError,
        lastKeyAt: performance.now(),
        finished: tick.finished,
        connected: true,
        disconnectedAt: null,
      });
    },
    onFinish: (localBreakdown) => {
      pitAudio.playFinishChime();
      // Show immediate local breakdown until authoritative race:result arrives
      setResult((prev) =>
        prev || {
          raceId: session?.raceId || 'practice',
          netWpm: localBreakdown.displayWpm,
          grossWpm: localBreakdown.grossWpm,
          acc: localBreakdown.accuracy,
          timeMs: localBreakdown.finishT,
          verified: false,
          flagged: false,
          breakdown: localBreakdown,
          localOnly: true,
        }
      );
    },
  });

  // Tab+Enter or Esc+Enter instant restart
  useEffect(() => {
    if (!session) return undefined;
    let armedAt = 0;
    const onKey = (e) => {
      if (e.key === 'Tab' || e.key === 'Escape') {
        armedAt = Date.now();
      } else if (e.key === 'Enter' && Date.now() - armedAt < 1500) {
        e.preventDefault();
        startPractice(session.textId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, startPractice]);

  const practiceParticipants = useMemo(() => {
    const base = [{ userId: playerId, username: user?.username || 'You', connected: true }];
    if (ghostSource === 'none') return base;
    const roomGhost =
      room?.raceId === session?.raceId
        ? room?.participants?.find((p) => p.isGhost)
        : null;
    if (roomGhost) {
      return [...base, roomGhost];
    }
    if (session?.ghostMeta?.userId) {
      return [
        ...base,
        {
          userId: session.ghostMeta.userId,
          username: session.ghostMeta.username || `Ghost (${ghostSource})`,
          isGhost: true,
          connected: true,
        },
      ];
    }
    return base;
  }, [playerId, user?.username, ghostSource, room, session?.raceId, session?.ghostMeta]);

  const ghostDelta = useMemo(() => {
    if (!result || ghostSource === 'none' || !finalResults?.results) return null;
    const ghostRow = finalResults.results.find((r) => r.isGhost);
    if (!ghostRow || typeof ghostRow.timeMs !== 'number' || typeof result.timeMs !== 'number') {
      return null;
    }
    return {
      username: ghostRow.username,
      diffMs: result.timeMs - ghostRow.timeMs,
      ghostWpm: ghostRow.netWpm,
    };
  }, [result, ghostSource, finalResults]);

  return (
    <div className="flex flex-col gap-8 py-4">
      <header className="hairline-b flex flex-wrap items-end justify-between gap-4 pb-4">
        <div>
          <span className="font-mono-label text-pending">SOLO TELEMETRY // PRACTICE</span>
          <h1 className="font-display mt-1 text-5xl font-extrabold uppercase">Practice Track</h1>
          <p className="mt-1 font-mono text-[11px] text-pending">{GHOST_HINTS[ghostSource]}</p>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <UnderlineTabs
            label="Ghost pace"
            options={GHOST_OPTS}
            value={ghostSource}
            onChange={setGhostSource}
          />
          <label className="flex cursor-pointer items-center gap-2 font-mono text-xs uppercase tracking-widest text-pending">
            <input
              type="checkbox"
              checked={stopOnError}
              onChange={(e) => setStopOnError(e.target.checked)}
              className="accent-accent"
            />
            <span>Stop on error</span>
          </label>
        </div>
      </header>

      {countdownAt && !goReady ? (
        <div className="hairline-all flex min-h-[320px] items-center justify-center bg-surface p-8">
          <StartLights
            startAt={countdownAt}
            serverNow={clock.serverNow}
            clockReady={clock.ready}
            rtt={clock.rtt}
            onGo={() => {
              setGoReady(true);
              setCountdownAt(null);
            }}
          />
        </div>
      ) : session ? (
        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 font-mono text-xs uppercase tracking-widest text-pending">
              <span>{config.modeLabels[session.mode]}</span>
              <span>{'//'}</span>
              <span className="flex items-center gap-1.5 text-correct">
                <GhostGlyph size={14} className="text-accent" />
                {ghostSource === 'none'
                  ? 'Solo Pace'
                  : session.ghostMeta?.username || `Ghost: ${ghostSource}`}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-pending">
                {copy.status.practiceRestartHint}
              </span>
              <PitButton size="sm" variant="secondary" onClick={() => startPractice(session.textId)}>
                <ReplayGlyph size={14} /> Restart
              </PitButton>
              <PitButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSession(null);
                  setCountdownAt(null);
                  setResult(null);
                  useRaceStore.getState().resetRace();
                }}
              >
                Exit session
              </PitButton>
            </div>
          </div>

          <Track
            trackProfile={session.trackProfile}
            participants={practiceParticipants}
            currentUserId={playerId}
            totalChars={session.text.length}
          />

          <TypingBay
            text={session.text}
            mode={session.mode}
            enabled={goReady && !result}
            hud={typing.hud}
            engineRef={typing.engineRef}
            onKeyDown={typing.handleKeyDown}
            onPasteBlocked={typing.handlePasteBlocked}
            onCompositionStart={typing.handleCompositionStart}
            onFocusChange={typing.handleFocusChange}
          />

          {result && (
            <div className="hairline-all grid gap-6 bg-surface p-6 md:grid-cols-12">
              <div className="md:col-span-4">
                <span className="font-mono-label text-pending">PRACTICE RUN</span>
                <div className="font-display-hero mt-2 text-8xl text-accent">
                  {result.netWpm}
                </div>
                <span className="font-mono-label text-pending">NET WPM</span>
              </div>
              <div className="grid grid-cols-2 gap-4 font-mono text-xs md:col-span-5 sm:grid-cols-3">
                <div>
                  <span className="text-pending">ACCURACY</span>
                  <div className="font-tabular mt-1 text-xl text-correct">{result.acc}%</div>
                </div>
                <div>
                  <span className="text-pending">TIME</span>
                  <div className="font-tabular mt-1 text-xl text-correct">
                    {(result.timeMs / 1000).toFixed(2)}s
                  </div>
                </div>
                <div>
                  <span className="text-pending">GROSS</span>
                  <div className="font-tabular mt-1 text-xl text-correct">
                    {result.breakdown?.grossWpm ?? result.grossWpm ?? result.netWpm}
                  </div>
                </div>
                <div>
                  <span className="text-pending">BACKSPACES</span>
                  <div className="font-tabular mt-1 text-xl text-correct">
                    {result.breakdown?.backspaces ?? 0}
                  </div>
                </div>
                <div>
                  <span className="text-pending">PEAK WINDOW</span>
                  <div className="font-tabular mt-1 text-xl text-correct">
                    {result.breakdown?.peakWindowWpm ?? result.netWpm}
                  </div>
                </div>
                <div>
                  <span className="text-pending">CADENCE STD</span>
                  <div className="font-tabular mt-1 text-xl text-correct">
                    {result.breakdown?.intervalStdMs ?? 0}ms
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-start justify-between gap-4 md:col-span-3">
                {!result.localOnly && (
                  <VerifiedSeal verified={result.verified} flagged={result.flagged} reasons={result.reasons} />
                )}
                {ghostDelta && (
                  <div
                    className={`border-l-2 px-3 py-1.5 font-mono text-xs ${
                      ghostDelta.diffMs <= 0
                        ? 'border-ok bg-ok/10 text-ok'
                        : 'border-error bg-error/10 text-error'
                    }`}
                  >
                    {ghostDelta.diffMs <= 0 ? 'BEAT ' : 'TRAILED '}
                    {ghostDelta.username} ({ghostDelta.ghostWpm} WPM) BY{' '}
                    {ghostDelta.diffMs <= 0 ? '' : '+'}
                    {(ghostDelta.diffMs / 1000).toFixed(2)}s
                  </div>
                )}
                <PitButton variant="primary" onClick={() => startPractice(session.textId)}>
                  Run again
                </PitButton>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <ModeDial
              label="Practice mode"
              options={MODE_OPTS}
              value={mode}
              onChange={(m) => {
                setMode(m);
                setPage(1);
                setSelectedTextId(null);
              }}
            />
            <UnderlineTabs
              label="Difficulty"
              options={DIFFICULTY_OPTS}
              value={difficulty}
              onChange={(d) => {
                setDifficulty(d);
                setPage(1);
              }}
            />
            <PitInput
              label="Filter texts"
              placeholder="Search topic or author..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-64"
            />
          </div>

          {textsState.loading ? (
            <RulerSkeleton rows={5} label="Loading sector texts" />
          ) : textsState.error ? (
            <ErrorState
              code={textsState.error.code}
              message={textsState.error.message}
              onRetry={loadTexts}
            />
          ) : textsState.items.length === 0 ? (
            <EmptyState icon={KeyboardGlyph} title={copy.status.emptyTexts} />
          ) : (
            <div className="hairline-t">
              {textsState.items.map((item) => {
                const active = selectedTextId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`hairline-b flex flex-wrap items-center justify-between gap-4 px-3 py-3 ${
                      active ? 'border-l-2 border-l-accent bg-surface/50' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedTextId(item.id)}
                      className="flex flex-1 flex-col items-start text-left"
                    >
                      <span className="font-mono text-sm text-correct">
                        {item.title || item.preview || `Sector #${item.id}`}
                      </span>
                      <span className="font-mono text-[11px] uppercase tracking-widest text-pending">
                        {item.mode || mode} · {item.difficulty || 'STANDARD'} · {item.length || item.charCount || '—'} chars
                      </span>
                    </button>
                    <PitButton
                      variant={active ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={starting}
                      onClick={() => {
                        setSelectedTextId(item.id);
                        startPractice(item.id);
                      }}
                    >
                      Start lap
                    </PitButton>
                  </div>
                );
              })}

              {textsState.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between font-mono text-xs text-pending">
                  <PitButton
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </PitButton>
                  <span>
                    Page {page} of {textsState.totalPages}
                  </span>
                  <PitButton
                    size="sm"
                    variant="secondary"
                    disabled={page >= textsState.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </PitButton>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
