import { create } from 'zustand';
import { useSettingsStore } from './settingsStore.js';

/**
 * @typedef {'RACER' | 'ADMIN' | 'GUEST'} UserRole
 * @typedef {{
 *   id: string,
 *   username: string,
 *   email?: string,
 *   role: UserRole,
 *   avgWpm?: number,
 *   settings?: { theme?: string, fontSize?: string, soundEnabled?: boolean, calmMode?: boolean }
 * }} AuthUser
 */

let refreshHandler = null;

/**
 * Register the API refresh function so boot() stays decoupled from circular imports.
 * @param {() => Promise<boolean>} fn
 */
export function registerRefreshHandler(fn) {
  refreshHandler = fn;
}

export const useAuthStore = create((set, get) => ({
  /** @type {AuthUser | null} */
  user: null,
  /** @type {string | null} Access token lives ONLY in memory (never localStorage). */
  accessToken: null,
  /** @type {'booting' | 'authenticated' | 'guest' | 'anonymous'} */
  status: 'booting',
  /** @type {string | null} */
  returnTo: null,
  /** @type {Record<string, string>} In-memory raceId -> claimToken fallback */
  claimTokens: {},

  setSession({ user, accessToken }) {
    const isGuest = user?.role === 'GUEST';
    if (user?.settings) {
      useSettingsStore.getState().reconcileFromServer(user.settings);
    }
    set({
      user,
      accessToken,
      status: isGuest ? 'guest' : 'authenticated',
    });
  },

  setAccessToken(accessToken) {
    set({ accessToken });
  },

  setReturnTo(path) {
    set({ returnTo: path });
  },

  clearSession() {
    set({
      user: null,
      accessToken: null,
      status: 'anonymous',
    });
  },

  saveClaimToken(raceId, token) {
    if (!raceId || !token) return;
    try {
      window.sessionStorage.setItem(`typerace_claim_${raceId}`, token);
    } catch {
      // ignore
    }
    set((s) => ({
      claimTokens: { ...s.claimTokens, [raceId]: token },
    }));
  },

  consumeClaimToken(raceId) {
    const stateToken = get().claimTokens[raceId];
    let sessionToken = null;
    try {
      sessionToken = window.sessionStorage.getItem(`typerace_claim_${raceId}`);
      window.sessionStorage.removeItem(`typerace_claim_${raceId}`);
    } catch {
      // ignore
    }
    if (stateToken) {
      set((s) => {
        const next = { ...s.claimTokens };
        delete next[raceId];
        return { claimTokens: next };
      });
    }
    return stateToken || sessionToken || null;
  },

  getLatestPendingClaim() {
    const entries = Object.entries(get().claimTokens);
    if (entries.length > 0) {
      const [raceId, token] = entries[entries.length - 1];
      return { raceId, token };
    }
    try {
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const key = window.sessionStorage.key(i);
        if (key && key.startsWith('typerace_claim_')) {
          return {
            raceId: key.replace('typerace_claim_', ''),
            token: window.sessionStorage.getItem(key),
          };
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async boot() {
    if (get().status !== 'booting') return;
    if (!refreshHandler) {
      set({ status: 'anonymous' });
      return;
    }
    try {
      const ok = await refreshHandler();
      if (!ok && get().status === 'booting') {
        set({ status: 'anonymous' });
      }
    } catch {
      set({ status: 'anonymous' });
    }
  },
}));
