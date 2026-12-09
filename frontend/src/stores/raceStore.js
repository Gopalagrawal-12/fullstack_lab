import { create } from 'zustand';

/**
 * Mutable high-frequency racer telemetry map kept OUTSIDE React state.
 * Updated at 10 Hz from `race:progress` and locally on keystrokes; read at 60 fps by Track3D / Track.
 * @type {Map<string, {
 *   userId: string,
 *   pos: number,
 *   wpm: number,
 *   rollingWpm: number,
 *   hasError: boolean,
 *   lastKeyAt: number,
 *   finished: boolean,
 *   connected: boolean,
 *   disconnectedAt: number | null,
 *   isGhost?: boolean,
 * }>}
 */
export const liveProgressMap = new Map();

/**
 * Module-scoped D1 vault holding `race:start` text strictly in memory until `serverNow() >= startAt`.
 * Never exposed in Zustand dev state, DOM, or Web Storage before GO.
 * @type {{ raceId: string, text: string, mode: string, startAt: number, stopOnError: boolean } | null}
 */
let sealedRaceStart = null;

export function sealRaceStart(payload) {
  sealedRaceStart = payload;
}

export function unsealRaceStartIfReady(serverNowMs) {
  if (!sealedRaceStart) return null;
  if (serverNowMs >= sealedRaceStart.startAt) {
    const unlocked = sealedRaceStart;
    sealedRaceStart = null;
    return unlocked;
  }
  return null;
}

export function clearSealedRaceStart() {
  sealedRaceStart = null;
}

export const useRaceStore = create((set) => ({
  raceId: null,
  startAt: null,
  mode: 'QUOTES',
  stopOnError: true,
  /** Text becomes non-null ONLY at or after GO (serverNow() >= startAt) */
  activeText: null,
  localStartPerf: 0,
  trackProfile: null,
  ghost: null,
  isSpectator: false,
  myResult: null,
  finalResults: null,

  setCountdown({ raceId, startAt }) {
    set({
      raceId: raceId || null,
      startAt,
      activeText: null,
      myResult: null,
      finalResults: null,
    });
  },

  setTrackMetadata({ raceId, trackProfile, startAt, mode, isSpectator, ghost }) {
    set((s) => ({
      raceId: raceId || s.raceId,
      trackProfile: trackProfile || s.trackProfile,
      startAt: startAt ?? s.startAt,
      mode: mode || s.mode,
      isSpectator: isSpectator ?? s.isSpectator,
      ghost: ghost !== undefined ? ghost : s.ghost,
    }));
  },

  releaseTextAtGo({ raceId, text, mode, stopOnError, localStartPerf }) {
    set({
      raceId,
      activeText: text,
      mode,
      stopOnError,
      localStartPerf,
      isSpectator: false,
    });
  },

  setMyResult(result) {
    set({ myResult: result });
  },

  setFinalResults(finalData) {
    set({ finalResults: finalData });
  },

  resetRace() {
    clearSealedRaceStart();
    liveProgressMap.clear();
    set({
      raceId: null,
      startAt: null,
      activeText: null,
      localStartPerf: 0,
      trackProfile: null,
      ghost: null,
      isSpectator: false,
      myResult: null,
      finalResults: null,
    });
  },
}));
