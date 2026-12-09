import { create } from 'zustand';

export const useRoomStore = create((set) => ({
  connected: false,
  reconnecting: false,
  /** Timestamp (ms epoch) when the 15 s reconnect grace period expires */
  reconnectDeadlineAt: null,
  serverShuttingDown: false,
  kickedReason: null,
  sessionExpiredInRace: false,
  lastError: null,
  /** @type {any} */
  room: null,

  setConnected(connected) {
    set({
      connected,
      reconnecting: !connected,
      reconnectDeadlineAt: connected ? null : Date.now() + 15_000,
    });
  },

  setRoom(room) {
    set({ room, lastError: null, kickedReason: null });
  },

  setShuttingDown(val) {
    set({ serverShuttingDown: Boolean(val) });
  },

  setKicked(reason) {
    set({ kickedReason: reason || 'Removed from grid.', room: null });
  },

  setSessionExpiredInRace(val) {
    set({ sessionExpiredInRace: Boolean(val) });
  },

  setError(err) {
    set({ lastError: err });
  },

  resetRoom() {
    set({
      room: null,
      kickedReason: null,
      lastError: null,
      serverShuttingDown: false,
      sessionExpiredInRace: false,
    });
  },
}));
