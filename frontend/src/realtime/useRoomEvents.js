import { useCallback, useEffect, useRef } from 'react';
import { getErrorCopy } from '../copy.js';
import { useAuthStore } from '../stores/authStore.js';
import { useRoomStore } from '../stores/roomStore.js';
import {
  liveProgressMap,
  sealRaceStart,
  useRaceStore,
} from '../stores/raceStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { SOCKET_EVENTS } from './events.js';
import { normalizers } from './normalizers.js';
import { connectSocket, emitWithAck, getSocket } from './socket.js';
import { useClockSync } from '../hooks/useClockSync.js';

/**
 * Central room & race socket wiring hook.
 * Normalizes every incoming event via Zod before updating Zustand or mutable telemetry maps.
 * Enforces D1: `race:start` text is held in memory outside React state until `serverNow() >= startAt`.
 * Stores callbacks in refs so socket listeners stay attached stably without teardown/re-attach loops.
 */
export function useRoomEvents({ activeCode, onReconnectRejoin } = {}) {
  const connected = useRoomStore((s) => s.connected);
  const setConnected = useRoomStore((s) => s.setConnected);
  const setRoom = useRoomStore((s) => s.setRoom);
  const setShuttingDown = useRoomStore((s) => s.setShuttingDown);
  const setKicked = useRoomStore((s) => s.setKicked);
  const setSessionExpiredInRace = useRoomStore((s) => s.setSessionExpiredInRace);
  const setError = useRoomStore((s) => s.setError);
  const pushToast = useToastStore((s) => s.push);
  const accessToken = useAuthStore((s) => s.accessToken);
  const userRole = useAuthStore((s) => s.user?.role);
  const saveClaimToken = useAuthStore((s) => s.saveClaimToken);

  const onReconnectRef = useRef(onReconnectRejoin);
  onReconnectRef.current = onReconnectRejoin;
  const roleRef = useRef(userRole);
  roleRef.current = userRole;
  const hadDisconnectRef = useRef(false);

  const sendPing = useCallback(async (t0) => {
    const res = await emitWithAck(SOCKET_EVENTS.TIME_PING, { t0 }, 3000);
    if (res.ok) return res.data;
    throw new Error('ping_failed');
  }, []);

  const clock = useClockSync({ connected, sendPing });

  useEffect(() => {
    if (!accessToken) return undefined;
    const sock = connectSocket();

    const onConnect = () => {
      setConnected(true);
      setShuttingDown(false);
      // Only trigger rejoin when recovering from an actual socket drop
      if (hadDisconnectRef.current && activeCode) {
        hadDisconnectRef.current = false;
        onReconnectRef.current?.(activeCode);
      }
    };

    const onDisconnect = () => {
      hadDisconnectRef.current = true;
      setConnected(false);
    };

    const onRoomState = (raw) => {
      const parsed = normalizers.roomState(raw);
      if (!parsed.success) return;
      const room = parsed.data;
      setRoom(room);

      for (const p of room.participants) {
        const prev = liveProgressMap.get(p.userId);
        liveProgressMap.set(p.userId, {
          userId: p.userId,
          pos: Math.max(prev?.pos || 0, p.pos || 0),
          wpm: p.wpm || 0,
          rollingWpm: prev?.rollingWpm || p.wpm || 0,
          hasError: prev?.hasError || false,
          lastKeyAt: prev?.lastKeyAt || 0,
          finished: Boolean(p.finished),
          connected: p.connected !== false,
          disconnectedAt: p.disconnectedAt || null,
          isGhost: Boolean(p.isGhost),
        });
      }

      if (room.status === 'WAITING') {
        useRaceStore.getState().resetRace();
      }
    };

    const onCountdown = (raw) => {
      const parsed = normalizers.countdown(raw);
      if (!parsed.success) return;
      useRaceStore.getState().setCountdown(parsed.data);
    };

    const onRaceStart = (raw) => {
      const parsed = normalizers.raceStart(raw);
      if (!parsed.success) return;
      const d = parsed.data;
      sealRaceStart({
        raceId: d.raceId,
        text: d.text,
        mode: d.mode,
        trackProfile: d.trackProfile || null,
        startAt: d.startAt,
        stopOnError: d.stopOnError,
      });
      useRaceStore.getState().setTrackMetadata({
        raceId: d.raceId,
        trackProfile: d.trackProfile || null,
        startAt: d.startAt,
        mode: d.mode,
        isSpectator: false,
        ghost: d.ghost || null,
      });
    };

    const onRaceTrack = (raw) => {
      const parsed = normalizers.raceTrack(raw);
      if (!parsed.success) return;
      useRaceStore.getState().setTrackMetadata({
        raceId: parsed.data.raceId,
        trackProfile: parsed.data.trackProfile || null,
        startAt: parsed.data.startAt,
        isSpectator: true,
      });
    };

    const onRaceProgress = (raw) => {
      const parsed = normalizers.raceProgress(raw);
      if (!parsed.success) return;
      for (const r of parsed.data.racers) {
        const prev = liveProgressMap.get(r.userId);
        const nextPos = Math.max(prev?.pos || 0, r.pos || 0);
        liveProgressMap.set(r.userId, {
          userId: r.userId,
          pos: nextPos,
          wpm: r.wpm ?? prev?.wpm ?? 0,
          rollingWpm: r.wpm ?? prev?.rollingWpm ?? 0,
          hasError: prev?.hasError || false,
          lastKeyAt: nextPos > (prev?.pos || 0) ? performance.now() : prev?.lastKeyAt || 0,
          finished: r.finished ?? prev?.finished ?? false,
          connected: r.connected ?? prev?.connected ?? true,
          disconnectedAt: r.connected === false ? prev?.disconnectedAt || Date.now() : null,
          isGhost: prev?.isGhost,
        });
      }
    };

    const onRaceResult = (raw) => {
      const parsed = normalizers.raceResult(raw);
      if (!parsed.success) return;
      const result = parsed.data;
      useRaceStore.getState().setMyResult(result);
      if (result.claimToken && roleRef.current === 'GUEST') {
        saveClaimToken(result.raceId, result.claimToken);
      }
    };

    const onRaceFinal = (raw) => {
      const parsed = normalizers.raceFinal(raw);
      if (!parsed.success) return;
      useRaceStore.getState().setFinalResults(parsed.data);
    };

    const onKicked = (raw) => {
      setKicked(raw?.reason || 'Removed from room by host.');
    };

    const onRoomError = (raw) => {
      const parsed = normalizers.roomError(raw);
      const code = parsed.success ? parsed.data.code : 'UNKNOWN';
      const msg = getErrorCopy(code, parsed.success ? parsed.data.message : undefined);
      setError({ code, message: msg });
      pushToast(msg, 'error');
    };

    const onShutdown = () => {
      setShuttingDown(true);
    };

    const onSessionExpired = () => {
      setSessionExpiredInRace(true);
    };

    sock.on('connect', onConnect);
    sock.on('disconnect', onDisconnect);
    sock.on(SOCKET_EVENTS.ROOM_STATE, onRoomState);
    sock.on(SOCKET_EVENTS.RACE_COUNTDOWN, onCountdown);
    sock.on(SOCKET_EVENTS.RACE_START, onRaceStart);
    sock.on(SOCKET_EVENTS.RACE_TRACK, onRaceTrack);
    sock.on(SOCKET_EVENTS.RACE_PROGRESS, onRaceProgress);
    sock.on(SOCKET_EVENTS.RACE_RESULT, onRaceResult);
    sock.on(SOCKET_EVENTS.RACE_FINAL, onRaceFinal);
    sock.on(SOCKET_EVENTS.ROOM_KICKED, onKicked);
    sock.on(SOCKET_EVENTS.ROOM_ERROR, onRoomError);
    sock.on(SOCKET_EVENTS.SERVER_SHUTDOWN, onShutdown);
    window.addEventListener('typerace:session-expired-in-race', onSessionExpired);

    if (sock.connected) setConnected(true);

    return () => {
      sock.off('connect', onConnect);
      sock.off('disconnect', onDisconnect);
      sock.off(SOCKET_EVENTS.ROOM_STATE, onRoomState);
      sock.off(SOCKET_EVENTS.RACE_COUNTDOWN, onCountdown);
      sock.off(SOCKET_EVENTS.RACE_START, onRaceStart);
      sock.off(SOCKET_EVENTS.RACE_TRACK, onRaceTrack);
      sock.off(SOCKET_EVENTS.RACE_PROGRESS, onRaceProgress);
      sock.off(SOCKET_EVENTS.RACE_RESULT, onRaceResult);
      sock.off(SOCKET_EVENTS.RACE_FINAL, onRaceFinal);
      sock.off(SOCKET_EVENTS.ROOM_KICKED, onKicked);
      sock.off(SOCKET_EVENTS.ROOM_ERROR, onRoomError);
      sock.off(SOCKET_EVENTS.SERVER_SHUTDOWN, onShutdown);
      window.removeEventListener('typerace:session-expired-in-race', onSessionExpired);
    };
  }, [
    accessToken,
    activeCode,
    pushToast,
    saveClaimToken,
    setConnected,
    setError,
    setKicked,
    setRoom,
    setSessionExpiredInRace,
    setShuttingDown,
  ]);

  return { clock, socket: getSocket() };
}
