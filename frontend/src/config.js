/**
 * Core Pit Wall configuration.
 * All external URLs come strictly from Vite env variables (no hard-coded origins in components).
 */
export const config = {
  apiUrl: (import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1').replace(/\/+$/, ''),
  socketUrl: (import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000').replace(/\/+$/, ''),
  enableDebug: import.meta.env.VITE_ENABLE_DEBUG === 'true',

  /** Typing modes supported by the server */
  modes: /** @type {const} */ (['QUOTES', 'CODE', 'HINGLISH', 'NUMBERS']),

  /** Room difficulty filters */
  difficulties: /** @type {const} */ (['ANY', 'EASY', 'MEDIUM', 'HARD']),

  difficultyLabels: {
    ANY: 'Mixed',
    EASY: 'Easy',
    MEDIUM: 'Medium',
    HARD: 'Hard',
  },

  /** Mode display labels */
  modeLabels: {
    QUOTES: 'Quotes',
    CODE: 'Code',
    HINGLISH: 'Hinglish',
    NUMBERS: 'Numbers',
  },

  /** Leaderboard periods */
  periods: /** @type {const} */ (['daily', 'weekly', 'all-time']),

  /** Licence class tiers derived from average Net WPM */
  licenceTiers: [
    { name: 'Rookie', minWpm: 0, code: 'CL-R' },
    { name: 'Club', minWpm: 45, code: 'CL-C' },
    { name: 'National', minWpm: 70, code: 'CL-N' },
    { name: 'Pro', minWpm: 95, code: 'CL-P' },
    { name: 'Elite', minWpm: 120, code: 'CL-E' },
  ],

  /** Room & timing constants (mirroring server D-decisions) */
  room: {
    minPlayers: 2,
    maxPlayers: 8,
    codeLength: 6,
    /** Allowed uppercase room code alphabet (no look-alikes 0/O/1/I/L) */
    codeAlphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
    reconnectGraceMs: 15_000,
    publicMatchmakingWaitMs: 10_000,
    postRaceNextMs: 8_000,
  },

  /** Typing batching and telemetry rules */
  typing: {
    batchIntervalMs: 200,
    maxBatchKeys: 60,
    maxBatchesPerSec: 10,
    minKeyThreshold: 15,
    fontSizes: {
      S: 18,
      M: 22,
      L: 26,
      XL: 30,
    },
  },

  /** Text submission validation rules */
  textRules: {
    minChars: 80,
    maxChars: 400,
  },

  /** Username / guest nickname validation */
  nicknamePattern: /^[A-Za-z0-9_ -]{3,16}$/,
};

/**
 * Derive a deterministic licence tier from an average WPM value.
 * @param {number} avgWpm
 * @returns {{ name: string, minWpm: number, code: string }}
 */
export function getLicenceTier(avgWpm = 0) {
  let matched = config.licenceTiers[0];
  for (const tier of config.licenceTiers) {
    if (avgWpm >= tier.minWpm) matched = tier;
  }
  return matched;
}
