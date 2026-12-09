import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { config } from '../config.js';
import { copy, getErrorCopy } from '../copy.js';
import { SOCKET_EVENTS } from '../realtime/events.js';
import { normalizers } from '../realtime/normalizers.js';
import { emitWithAck, getSocket } from '../realtime/socket.js';
import { useRoomEvents } from '../realtime/useRoomEvents.js';
import { useAuthStore } from '../stores/authStore.js';
import { useRoomStore } from '../stores/roomStore.js';
import { liveProgressMap, unsealRaceStartIfReady, useRaceStore } from '../stores/raceStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { useTyping } from '../hooks/useTyping.js';
import { TimingTower } from '../components/TimingTower.jsx';
import { StartLights } from '../components/StartLights.jsx';
import { TypingBay } from '../components/TypingBay.jsx';
import { Track } from '../components/Track.jsx';
import { PhotoFinish } from '../components/PhotoFinish.jsx';
import { ModeDial, UnderlineTabs } from '../components/ModeDial.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { ClockDebugOverlay } from '../components/ClockDebugOverlay.jsx';
import { CopyGlyph, KickGlyph } from '../components/glyphs/index.jsx';
import { pitAudio } from '../engine/sound.js';
import { buildTrackProfile } from '../engine/trackProfile.js';
import KeyboardRequired from './KeyboardRequired.jsx';

const MODE_OPTS = config.modes.map((m) => ({ value: m, label: config.modeLabels[m] }));
// StrictMode-safe leave debounce so React 18 dev double-mount doesn't immediately leave & destroy rooms
const DIFFICULTY_OPTS = config.difficulties.map((d) => ({
  value: d,
  label: config.difficultyLabels[d],
}));

const pendingLeaveTimers = new Map();

function useNeedsPhysicalKeyboard() {
  const [touchOnly, setTouchOnly] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const noHover = window.matchMedia('(hover: none)').matches;
    setTouchOnly(coarse && noHover && window.innerWidth < 768);
  }, []);
  return touchOnly;
}

/**
 * Isolated drain timer so countdown ticking in WAITING/FINISHED/reconnect
 * never forces Race or TypingBay to re-render at 10 Hz during RUNNING races.
 */
function DrainCountdown({ targetAt, durationMs, label, variant = 'bar' }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  if (variant === 'banner') {
    const sec = targetAt ? Math.max(0, Math.ceil((targetAt - now) / 1000)) : 15;
    return (
      <div role="alert" className="border border-error bg-surface px-4 py-2 font-mono text-xs text-error">
        {copy.status.linkLost(sec)}
      </div>
    );
  }

  const secs = Math.max(0, Math.ceil((targetAt - now) / 1000));
  const pct = Math.max(0, Math.min(100, ((targetAt - now) / durationMs) * 100));
  return (
    <div className="mb-4">
      <div className="mb-1 flex justify-between font-mono-label text-pending">
        <span>{label}</span>
        <span>{secs}s</span>
      </div>
      <div className="h-[2px] w-full bg-hairline">
        <div
          className="h-full bg-accent transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function Race() {
  const { code } = useParams();
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);

  const user = useAuthStore((s) => s.user);
  const authStatus = useAuthStore((s) => s.status);
  const room = useRoomStore((s) => s.room);
  const connected = useRoomStore((s) => s.connected);
  const reconnecting = useRoomStore((s) => s.reconnecting);
  const reconnectDeadlineAt = useRoomStore((s) => s.reconnectDeadlineAt);
  const serverShuttingDown = useRoomStore((s) => s.serverShuttingDown);
  const kickedReason = useRoomStore((s) => s.kickedReason);
  const sessionExpiredInRace = useRoomStore((s) => s.sessionExpiredInRace);
  const lastError = useRoomStore((s) => s.lastError);
  const resetRoom = useRoomStore((s) => s.resetRoom);

  const raceId = useRaceStore((s) => s.raceId);
  const activeText = useRaceStore((s) => s.activeText);
  const raceStartAt = useRaceStore((s) => s.startAt);
  const raceMode = useRaceStore((s) => s.mode);
  const trackProfile = useRaceStore((s) => s.trackProfile);
  const stopOnError = useRaceStore((s) => s.stopOnError);
  const localStartPerf = useRaceStore((s) => s.localStartPerf);
  const isSpectator = useRaceStore((s) => s.isSpectator);
  const myResult = useRaceStore((s) => s.myResult);
  const finalResults = useRaceStore((s) => s.finalResults);
  const releaseTextAtGo = useRaceStore((s) => s.releaseTextAtGo);
  const resetRace = useRaceStore((s) => s.resetRace);

  const [copied, setCopied] = useState(false);
  const touchOnly = useNeedsPhysicalKeyboard();

  const joinRoom = useCallback(
    async (targetCode) => {
      const upper = String(targetCode || '').toUpperCase();
      if (!upper) return;
      const res = await emitWithAck(SOCKET_EVENTS.ROOM_JOIN, { code: upper });
      if (!res.ok) {
        useRoomStore.getState().setError(res.error);
        pushToast(getErrorCopy(res.error?.code, res.error?.message), 'error');
        return;
      }
      const parsed = normalizers.roomState(res.data);
      if (parsed.success) {
        useRoomStore.getState().setRoom(parsed.data);
        for (const p of parsed.data.participants) {
          if (!liveProgressMap.has(p.userId)) {
            liveProgressMap.set(p.userId, {
              userId: p.userId,
              pos: p.pos || 0,
              wpm: p.wpm || 0,
              rollingWpm: p.wpm || 0,
              hasError: false,
              lastKeyAt: 0,
              finished: Boolean(p.finished),
              connected: p.connected !== false,
              disconnectedAt: p.disconnectedAt || null,
              isGhost: Boolean(p.isGhost),
            });
          }
        }
      }
    },
    [pushToast]
  );

  const { clock } = useRoomEvents({
    activeCode: code,
    onReconnectRejoin: joinRoom,
  });

  // Redirect unauthenticated users to /auth guest tab so they have a socket token
  useEffect(() => {
    if (authStatus === 'anonymous') {
      navigate('/auth', { replace: true, state: { from: `/race/${code}`, tab: 'guest' } });
    }
  }, [authStatus, code, navigate]);

  // Join room on mount (cancelling any StrictMode simulated unmount timer)
  const userId = user?.id || null;
  useEffect(() => {
    if (!userId || !code) return undefined;
    const upper = code.toUpperCase();
    const pending = pendingLeaveTimers.get(upper);
    if (pending) {
      clearTimeout(pending);
      pendingLeaveTimers.delete(upper);
    }
    joinRoom(upper);
    return () => {
      const t = setTimeout(() => {
        pendingLeaveTimers.delete(upper);
        getSocket().emit(SOCKET_EVENTS.ROOM_LEAVE, { code: upper });
        liveProgressMap.clear();
        resetRoom();
        resetRace();
      }, 120);
      pendingLeaveTimers.set(upper, t);
    };
  }, [code, userId, joinRoom, resetRoom, resetRace]);

  const handleGoRelease = useCallback(() => {
    const unlocked = unsealRaceStartIfReady(clock.serverNow());
    if (unlocked) {
      const deltaToStart = unlocked.startAt - clock.serverNow();
      const startPerf = performance.now() + deltaToStart;
      releaseTextAtGo({
        raceId: unlocked.raceId,
        text: unlocked.text,
        mode: unlocked.mode,
        stopOnError: unlocked.stopOnError,
        localStartPerf: startPerf,
      });
    }
  }, [clock, releaseTextAtGo]);

  // Safety rAF check in case room:state transitions to RUNNING directly
  useEffect(() => {
    if (room?.status === 'RUNNING' && !activeText && !isSpectator) {
      handleGoRelease();
    }
  }, [room?.status, activeText, isSpectator, handleGoRelease]);

  const sendBatch = useCallback(
    async (batch) => {
      if (!raceId) return undefined;
      const res = await emitWithAck(SOCKET_EVENTS.RACE_KEYS, { raceId, ...batch });
      return res.ok ? res.data : undefined;
    },
    [raceId]
  );

  const sendSignal = useCallback(
    (sig) => {
      if (!raceId) return;
      getSocket().emit(SOCKET_EVENTS.RACE_SIGNAL, { raceId, ...sig });
    },
    [raceId]
  );

  const handleLocalProgress = useCallback(
    (tick) => {
      if (!user?.id) return;
      liveProgressMap.set(user.id, {
        userId: user.id,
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
    [user?.id]
  );

  const handleKeyFeedback = useCallback((kind) => {
    if (kind === 'error') pitAudio.playErrorThud();
    else pitAudio.playKeyTick();
  }, []);

  const handleFinishAudio = useCallback(() => {
    pitAudio.playFinishChime();
  }, []);

  const typing = useTyping({
    text: activeText || '',
    mode: raceMode,
    stopOnError,
    enabled: room?.status === 'RUNNING' && Boolean(activeText) && !isSpectator,
    localStartPerf,
    onSendBatch: sendBatch,
    onSendSignal: sendSignal,
    onKeyFeedback: handleKeyFeedback,
    onProgressTick: handleLocalProgress,
    onFinish: handleFinishAudio,
  });

  // Resend unacked batches ONLY ONCE when recovering from an actual socket disconnect
  const resendRef = useRef(typing.resendUnacked);
  resendRef.current = typing.resendUnacked;
  const wasDisconnectedRef = useRef(false);

  useEffect(() => {
    if (!connected) {
      if (room?.status === 'RUNNING') wasDisconnectedRef.current = true;
      return;
    }
    if (wasDisconnectedRef.current && room?.status === 'RUNNING') {
      wasDisconnectedRef.current = false;
      const me = room.participants?.find((p) => p.userId === user?.id);
      if (typeof me?.lastAcceptedSeq === 'number') {
        resendRef.current(me.lastAcceptedSeq);
      }
    }
  }, [connected, room, user?.id]);

  const computedTrackProfile = useMemo(
    () => trackProfile || (activeText ? buildTrackProfile(activeText, raceMode) : null),
    [trackProfile, activeText, raceMode]
  );

  // Memoize sorted live standings only on participant updates
  const liveStandingsRows = useMemo(() => {
    if (!room?.participants) return [];
    const totalLen = Math.max(1, room.totalChars || activeText?.length || 1);
    return [...room.participants]
      .sort((a, b) => (b.pos || 0) - (a.pos || 0))
      .map((p, i) => ({
        ...p,
        rank: i + 1,
        metricText: `${p.wpm || 0} WPM`,
        secondaryText: `${Math.round(((p.pos || 0) / totalLen) * 100)}%`,
      }));
  }, [room?.participants, room?.totalChars, activeText?.length]);

  if (touchOnly) {
    return <KeyboardRequired />;
  }

  if (kickedReason) {
    return (
      <section className="mx-auto my-12 max-w-xl border border-error bg-surface p-8">
        <div className="flex items-center gap-2 text-error">
          <KickGlyph size={20} />
          <span className="font-mono-label">REMOVED FROM GRID</span>
        </div>
        <h1 className="font-display mt-3 text-5xl font-extrabold uppercase">Kicked by host</h1>
        <p className="mt-2 font-mono text-sm text-pending">{kickedReason}</p>
        <div className="mt-6">
          <PitButton variant="primary" onClick={() => navigate('/')}>
            Return to grid
          </PitButton>
        </div>
      </section>
    );
  }

  if (lastError?.code === 'ROOM_NOT_FOUND' && !room) {
    return (
      <section className="mx-auto my-12 max-w-xl border border-hairline bg-surface p-8">
        <span className="font-mono-label text-error">ROOM_NOT_FOUND</span>
        <h1 className="font-display mt-2 text-5xl font-extrabold uppercase">Room lost</h1>
        <p className="mt-2 font-mono text-sm text-pending">{copy.errors.ROOM_NOT_FOUND}</p>
        <div className="mt-6">
          <PitButton variant="primary" onClick={() => navigate('/')}>
            Back to starting grid
          </PitButton>
        </div>
      </section>
    );
  }

  const isHost = Boolean(room && user && room.hostId === user.id);

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast('Copy failed — copy URL from address bar.', 'warn');
    }
  };

  return (
    <div className="relative flex flex-col gap-6 py-4">
      {/* Persistent connection loss banner */}
      {reconnecting && room && (
        <DrainCountdown variant="banner" targetAt={reconnectDeadlineAt} />
      )}

      {sessionExpiredInRace && (
        <div className="border border-accent bg-surface px-4 py-2 font-mono text-xs text-accent">
          {copy.status.sessionExpired}
        </div>
      )}

      {serverShuttingDown && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg/95 p-6">
          <span className="font-mono-label text-accent">MAINTENANCE WINDOW</span>
          <h2 className="font-display mt-2 text-6xl font-extrabold uppercase">
            {copy.status.serverShutdown}
          </h2>
          <p className="mt-3 font-mono text-xs text-pending">Reconnecting automatically...</p>
        </div>
      )}

      {/* Compact room bar (hidden/minimized during RUNNING) */}
      <div className="hairline-b flex flex-wrap items-center justify-between gap-4 pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono-label text-pending">SECTOR // {code}</span>
          <span className="font-mono text-xs uppercase text-correct">
            {room ? config.modeLabels[room.mode] : 'CONNECTING'}
          </span>
          {room?.difficulty && (
            <span className="border border-hairline px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-pending">
              {config.difficultyLabels[room.difficulty] || room.difficulty}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
              connected
                ? 'border-ok/40 text-ok'
                : 'border-error/40 text-error'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-ok' : 'bg-error'}`} />
            {connected
              ? room
                ? `${room.participants.filter((p) => !p.isGhost && p.connected !== false).length}/${room.participants.filter((p) => !p.isGhost).length || 1} CONNECTED`
                : 'SOCKET LIVE'
              : 'RECONNECTING'}
          </span>
          {room?.status === 'WAITING' && (
            <span className="font-mono text-xs text-accent">
              {copy.status.waitingGrid(room.participants.length, room.maxPlayers)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {room?.isPrivate && (
            <PitButton size="sm" variant="secondary" onClick={copyInvite}>
              <CopyGlyph size={14} /> {copied ? copy.status.copied : 'Invite link'}
            </PitButton>
          )}
          <PitButton
            size="sm"
            variant="ghost"
            onClick={() => {
              const upper = String(code || '').toUpperCase();
              const pending = pendingLeaveTimers.get(upper);
              if (pending) {
                clearTimeout(pending);
                pendingLeaveTimers.delete(upper);
              }
              getSocket().emit(SOCKET_EVENTS.ROOM_LEAVE, { code: upper });
              liveProgressMap.clear();
              resetRoom();
              resetRace();
              navigate('/');
            }}
          >
            Leave grid
          </PitButton>
        </div>
      </div>

      {!room ? (
        <RulerSkeleton rows={5} label="Connecting to grid telemetry" />
      ) : (
        <>
          {/* WAITING STATE */}
          {room.status === 'WAITING' && (
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                {room.matchmakingEndsAt && !room.isPrivate && (
                  <DrainCountdown
                    targetAt={room.matchmakingEndsAt}
                    durationMs={config.room.publicMatchmakingWaitMs}
                    label="AUTO-START COUNTDOWN"
                  />
                )}

                <TimingTower
                  rows={room.participants.map((p, idx) => ({
                    ...p,
                    rank: idx + 1,
                    isHost: p.userId === room.hostId || p.isHost,
                    statusText: p.connected ? 'READY' : 'OFFLINE',
                    metricText: p.isGhost ? 'GHOST' : 'GRID',
                  }))}
                  currentUserId={user?.id}
                  metricLabel="SLOT"
                  secondaryLabel="STATUS"
                  showHostActions={room.isPrivate && isHost}
                  onKick={(targetUserId) =>
                    emitWithAck(SOCKET_EVENTS.HOST_KICK, { code: room.code, userId: targetUserId })
                  }
                />
              </div>

              <aside className="hairline-l flex flex-col gap-6 lg:col-span-4 lg:pl-6">
                {room.isPrivate && isHost ? (
                  <>
                    <div>
                      <span className="font-mono-label mb-2 block text-pending">HOST // MODE</span>
                      <ModeDial
                        label="Room mode"
                        options={MODE_OPTS}
                        value={room.mode}
                        onChange={(m) =>
                          emitWithAck(SOCKET_EVENTS.HOST_SETTINGS, { code: room.code, mode: m })
                        }
                      />
                    </div>
                    <div>
                      <span className="font-mono-label mb-2 block text-pending">
                        HOST // TRACK DIFFICULTY
                      </span>
                      <UnderlineTabs
                        label="Host track difficulty"
                        options={DIFFICULTY_OPTS}
                        value={room.difficulty || 'ANY'}
                        onChange={(d) =>
                          emitWithAck(SOCKET_EVENTS.HOST_SETTINGS, { code: room.code, difficulty: d })
                        }
                      />
                    </div>
                    <div>
                      <span className="font-mono-label mb-2 block text-pending">
                        HOST // MAX PLAYERS
                      </span>
                      <div className="inline-flex border border-hairline font-mono text-sm">
                        <button
                          type="button"
                          onClick={() =>
                            emitWithAck(SOCKET_EVENTS.HOST_SETTINGS, {
                              code: room.code,
                              maxPlayers: Math.max(2, room.maxPlayers - 1),
                            })
                          }
                          className="hairline-r px-3 py-1.5"
                        >
                          -
                        </button>
                        <span className="px-4 py-1.5 text-accent">{room.maxPlayers}</span>
                        <button
                          type="button"
                          onClick={() =>
                            emitWithAck(SOCKET_EVENTS.HOST_SETTINGS, {
                              code: room.code,
                              maxPlayers: Math.min(8, room.maxPlayers + 1),
                            })
                          }
                          className="hairline-l px-3 py-1.5"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <PitButton
                      variant="primary"
                      size="lg"
                      onClick={() => emitWithAck(SOCKET_EVENTS.HOST_START, { code: room.code })}
                    >
                      Start race
                    </PitButton>
                  </>
                ) : (
                  <div className="hairline-all p-5 font-mono text-xs text-pending">
                    {room.isPrivate
                      ? 'Waiting for host to trigger start lights.'
                      : 'Waiting for grid to fill (starts 10 s after 2nd racer joins).'}
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* COUNTDOWN OVERLAY */}
          {room.status === 'COUNTDOWN' && (
            <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-bg/95 p-6">
              <StartLights
                startAt={raceStartAt || room.startAt}
                serverNow={clock.serverNow}
                clockReady={clock.ready}
                rtt={clock.rtt}
                onGo={handleGoRelease}
              />
            </div>
          )}

          {/* RUNNING STATE */}
          {room.status === 'RUNNING' && (
            <div className="flex flex-col gap-6">
              {isSpectator && (
                <div className="border-l-2 border-accent bg-surface px-4 py-3 font-mono text-xs text-accent">
                  {copy.status.youAreNext}
                </div>
              )}

              <Track
                trackProfile={computedTrackProfile}
                participants={room.participants}
                currentUserId={user?.id}
                totalChars={room.totalChars || activeText?.length || 200}
              />

              {!isSpectator && activeText && (
                <>
                  {typing.hud.finished ? (
                    <div className="hairline-all bg-surface p-6 font-mono text-sm text-accent">
                      {copy.status.finishedWaiting} — {typing.hud.wpm} WPM ({typing.hud.accuracy}%)
                    </div>
                  ) : (
                    <TypingBay
                      text={activeText}
                      mode={raceMode}
                      enabled={true}
                      hud={typing.hud}
                      engineRef={typing.engineRef}
                      onKeyDown={typing.handleKeyDown}
                      onPasteBlocked={typing.handlePasteBlocked}
                      onCompositionStart={typing.handleCompositionStart}
                      onFocusChange={typing.handleFocusChange}
                    />
                  )}
                </>
              )}

              <TimingTower
                rows={liveStandingsRows}
                currentUserId={user?.id}
                metricLabel="PACE"
                secondaryLabel="DIST"
              />
            </div>
          )}

          {/* FINISHED STATE */}
          {room.status === 'FINISHED' && (
            <div className="flex flex-col gap-6">
              {room.nextRaceAt && (
                <DrainCountdown
                  targetAt={room.nextRaceAt}
                  durationMs={config.room.postRaceNextMs}
                  label="NEXT GRID FORMATION"
                />
              )}

              <PhotoFinish
                myResult={myResult}
                finalResults={finalResults?.results || []}
                currentUserId={user?.id}
              />

              {user?.role === 'GUEST' && myResult?.claimToken && (
                <div className="border-l-2 border-accent bg-surface p-4 flex flex-wrap items-center justify-between gap-4">
                  <span className="font-mono text-xs text-correct">
                    Guest lap recorded. Register or sign in to keep this result on your licence.
                  </span>
                  <Link to="/auth" state={{ tab: 'register', from: `/result/${myResult.raceId}` }}>
                    <PitButton variant="primary" size="sm">
                      Claim lap to licence
                    </PitButton>
                  </Link>
                </div>
              )}

              <TimingTower
                rows={finalResults?.results || room.participants}
                currentUserId={user?.id}
                metricLabel="NET WPM"
                secondaryLabel="GAP"
              />
            </div>
          )}
        </>
      )}

      <ClockDebugOverlay clock={clock} />
    </div>
  );
}
