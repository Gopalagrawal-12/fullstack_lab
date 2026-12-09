/**
 * Central tunable constants and thresholds (no magic numbers scattered through domain/services).
 * Every threshold includes a concise rationale comment.
 */
export const CONSTANTS = {
  MODES: /** @type {const} */ (['QUOTES', 'CODE', 'HINGLISH', 'NUMBERS']),
  ROLES: /** @type {const} */ (['RACER', 'ADMIN', 'GUEST']),
  DIFFICULTIES: /** @type {const} */ (['EASY', 'MEDIUM', 'HARD']),
  ROOM_DIFFICULTIES: /** @type {const} */ (['ANY', 'EASY', 'MEDIUM', 'HARD']),
  TEXT_STATUSES: /** @type {const} */ (['PENDING', 'ACTIVE', 'DISABLED']),
  ROOM_STATUSES: /** @type {const} */ (['WAITING', 'COUNTDOWN', 'RUNNING', 'FINISHED']),
  FLAG_STATUSES: /** @type {const} */ (['OPEN', 'CONFIRMED', 'DISMISSED']),

  // Room & Matchmaking (D11, D12, D13)
  MAX_ROOM_SIZE: 8, // Maximum racers per arena grid
  MIN_ROOM_SIZE: 2, // Minimum players for private or public multi-racer grid
  ROOM_CODE_LENGTH: 6, // 6 uppercase chars without look-alikes
  ROOM_CODE_ALPHABET: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', // Excludes 0/O/1/I/L
  PUBLIC_WAIT_MS: 10_000, // 10s matchmaking wait after 2nd racer joins (D11)
  COUNTDOWN_MS: 5_000, // 5 start-light seconds
  TEXT_LEAD_MS: 250, // Emit race:start 250ms before GO (D1)
  PRACTICE_COUNTDOWN_MS: 3_000, // Short 3s countdown for solo practice (D8)
  PROGRESS_TICK_MS: 100, // 10 Hz live progress broadcast
  DISCONNECT_GRACE_MS: 15_000, // Hold disconnected racer slot for 15s before DNF (D13)
  RACE_END_AFTER_FIRST_MS: 120_000, // Force race end 120s after 1st finisher (D12)
  RACE_HARD_CAP_MS: 300_000, // Absolute 5-min race timeout from startAt (D12)
  FINAL_SEQ_WAIT_MS: 2_000, // Wait up to 2s for out-of-order final batches (D12)
  RESULTS_WINDOW_MS: 8_000, // 8s podium window before room resets to WAITING (D12)
  RECENT_ROOM_TEXTS_EXCLUDE: 5, // Avoid repeating last 5 texts in a room

  // Typing & Batching (D3, D5)
  MAX_BATCH_KEYS: 60, // Cap per race:keys batch
  MAX_BATCHES_PER_SEC: 10, // Token bucket rate limit on race:keys
  CLOCK_FUTURE_TOLERANCE_MS: 400, // Max allowed batch timestamp lead over arrival (D3)
  CLOCK_STALE_TOLERANCE_MS: 3_000, // Max allowed batch staleness before CLOCK_TAMPER (D3)
  RESERVED_BACKSPACE_CODE: -1, // Compact keystroke storage code for Backspace
  RESERVED_ENTER_CODE: -2, // Compact keystroke storage code for Enter (\n)

  // Text submission rules (D5, TXT-1)
  TEXT_MIN_CHARS: 80,
  TEXT_MAX_CHARS: 400,

  // Scoring, Leaderboard & Stats (D9, D10, D17)
  LEADERBOARD_MIN_RACES: 10, // Minimum clean finished races in mode to appear on board (D10)
  LEADERBOARD_CACHE_TTL_MS: 30_000, // 30s cache per (period, mode) (D9)
  KEYSTROKE_RETENTION_DAYS: 30, // TTL for non-PB/non-open-flag keystroke logs (D17)
  MIN_WEAK_KEY_PRESSES: 15, // Hide heatmap keys below statistical significance
  SYNTHETIC_GHOST_WPM: 62, // Fallback pace bot WPM when no PB/topRun exists (D2)

  // Anti-cheat thresholds & weights (CHEAT-1, D18, D19)
  SPEED_CEILING_WPM: 220, // Hard flag netWpm threshold
  WINDOW_CEILING_WPM: 300, // Hard flag 2s sliding window threshold (> 50 chars in 2s)
  WINDOW_CEILING_MIN_KEYS: 20, // Avoid false positives on short number bursts
  LOW_VARIANCE_STD_MS: 12, // Robotic regularity std-dev cutoff
  LOW_VARIANCE_MIN_KEYS: 50, // Minimum intervals before applying LOW_VARIANCE
  FIRST_KEY_MIN_MS: 120, // Sub-120ms reaction after GO triggers IMPOSSIBLE_FIRST_KEY
  PASTE_IDENTICAL_TS_COUNT: 20, // > 20 identical-timestamp chars triggers PASTE (unless coarse timer)
  COARSE_TIMER_RATIO: 0.9, // >= 90% multiples of 100ms skips LOW_VARIANCE & identical-TS PASTE (D18)
  FLAG_THRESHOLD_SCORE: 0.8, // Weighted sum threshold to flag a run
  ANTICHEAT_WEIGHTS: {
    LOW_VARIANCE: 0.6,
    BLUR: 0.4,
    IMPOSSIBLE_FIRST_KEY: 0.3,
    SEQ_GAP: 0.5,
    CLOCK_TAMPER: 0.5,
  },

  // Track Profile thresholds (A1 / D21)
  TRACK_PROFILE_VERSION: 1,
  TRACK_LAUNCH_STRAIGHT_CHARS: 18,
  TRACK_FINISH_STRAIGHT_CHARS: 10,
  TRACK_MIN_CORNER_CHARS: 8,
  TRACK_MERGE_GAP_CHARS: 6,
  TRACK_MAX_CORNERS: 12,
  TRACK_THRESHOLDS: {
    KINK: 0.35,
    CORNER: 0.55,
    HAIRPIN: 0.75,
    HYSTERESIS: 0.03,
  },

  // Auth & Security (D14, D16)
  CLAIM_TOKEN_TTL_HOURS: 24, // Guest claim window (D14)
  AUTH_EXPIRING_LEAD_MS: 60_000, // Emit auth:expiring 60s before JWT expiry (D16)
  NICKNAME_REGEX: /^[A-Za-z0-9_ -]{3,16}$/,
  PROFANITY_WORDS: ['fuck', 'shit', 'bitch', 'asshole', 'cunt', 'nigger', 'faggot', 'whore'],
};
