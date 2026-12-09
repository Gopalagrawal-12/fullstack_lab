/**
 * Central microcopy dictionary ("The Pit Wall" voice).
 * Short, dry, competitive — never cute-corporate or filler.
 * Keyed by screen state and backend error / reason codes.
 */
export const copy = {
  brand: 'TYPERACE',
  subtitle: 'PIT WALL // TELEMETRY',

  nav: {
    grid: 'Grid',
    practice: 'Practice',
    leaderboard: 'Standings',
    submit: 'Submit Text',
    admin: 'Stewards',
    auth: 'Sign In',
    profile: 'Licence',
  },

  status: {
    booting: 'Scrutineering...',
    syncingClock: 'Syncing clock...',
    waitingGrid: (count, max) => `Grid forming — ${count} of ${max}`,
    lightsOutIn: 'Lights out in',
    finishedWaiting: 'FINISHED — waiting for others',
    youAreNext: "Spectating — you're next on grid",
    linkLost: (sec) => `LINK LOST — reconnecting (${sec}s)`,
    linkLostHold: 'Link lost. Holding your place for 15 s.',
    serverShutdown: 'RACE CONTROL RESTARTING',
    sessionExpired: 'Session expired. Re-authenticate after this lap.',
    clickToFocus: 'Click to focus cockpit',
    keyboardRequired: 'KEYBOARD REQUIRED',
    keyboardRequiredDetail:
      'Live racing requires a physical keyboard. Results, standings, and licences remain open.',
    adminNoRace: "Admins don't race. Use Stewards console.",
    racersOnly: 'Racers only. Register or sign in to enter the grid.',
    stewardsOnly: 'Stewards only. Insufficient clearance.',
    offTrack: 'Off track.',
    offTrackDetail: 'No timing sector exists at this route.',
    emptyHistory: 'No laps yet. Go set one.',
    emptyLeaderboard: 'Nobody on the board yet.',
    emptyTexts: 'No texts match these parameters.',
    emptyFlags: 'No open inquiries.',
    submittedText: 'Submitted — awaiting steward approval.',
    copied: 'COPIED',
    newBest: 'NEW BEST',
    verifiedSeal: 'VERIFIED BY SERVER',
    underReview: 'UNDER REVIEW',
    underReviewDetail: 'Under review. Stewards are looking at this run.',
    dnf: 'Did not finish',
    disqualified: 'Disqualified.',
    practiceRestartHint: 'Tab + Enter or Esc + Enter for instant restart',
  },

  home: {
    quickRace: 'Quick Race',
    quickRaceSub: 'Find a grid.',
    createRoom: 'Create room',
    practice: 'Practice',
    joinWithCode: 'Join with code',
    todaysBoard: "Today's board",
    liveRacers: 'On track',
    guestPrompt: 'Guest seat open. Register to keep your licence and PBs.',
  },

  toasts: {
    prefix: 'RACE CONTROL: ',
    pasteFoul: 'Paste is a foul. Direct keystrokes only.',
    imeBlocked: 'Direct keyboard input only.',
    rateLimited: (sec) =>
      sec ? `Telemetry throttled. Retry in ${sec}s.` : 'Rate limit reached. Hold.',
    roomLeft: 'Left grid.',
    kicked: 'Removed from room by host.',
    settingsSaved: 'Pit settings updated.',
    claimSuccess: 'Lap claimed to licence.',
  },

  /** Human phrases for backend error codes */
  errors: {
    UNAUTHENTICATED: 'Credentials missing or expired.',
    FORBIDDEN: 'Stewards only. Clearance denied.',
    GUEST_NOT_ALLOWED: 'Racers only. Guests cannot use this sector.',
    VALIDATION_ERROR: 'Check highlighted telemetry fields.',
    CONFLICT: 'Entry conflicts with an existing record.',
    TEXT_INVALID: 'Text failed scrutineering rules.',
    ROOM_FULL: 'Grid is full (8/8).',
    ROOM_NOT_FOUND: 'Room code not found or session closed.',
    RACE_IN_PROGRESS: 'Session already underway. Joining as spectator.',
    BANNED: 'Disqualified. Account suspended by stewards.',
    RATE_LIMITED: 'Too many requests. Hold position.',
    TIMEOUT: 'Race Control did not respond in 5 s.',
    NETWORK_ERROR: 'No uplink to Race Control.',
    SELF_BAN_FORBIDDEN: 'Steward cannot disqualify own licence.',
    LAST_ADMIN_FORBIDDEN: 'Cannot remove the final active steward.',
    UNKNOWN: 'Unexpected telemetry fault.',
  },

  /** Plain-language anti-cheat / flag reason dictionary */
  reasons: {
    SPEED_CEILING: 'Speed beyond human limit',
    ZERO_VARIANCE: 'Robotic keystroke cadence (zero variance)',
    LOW_INTERVAL_STD: 'Unnatural inter-key timing regularity',
    PASTE_DETECTED: 'Clipboard paste signal triggered',
    IME_DETECTED: 'Composition / IME input detected',
    IMPOSSIBLE_BURST: 'Sub-millisecond keystroke burst',
    TELEPORT_PROGRESS: 'Non-monotonic character jump',
    CLOCK_TAMPER: 'Client timestamp drift outside tolerance',
    FOCUS_ANOMALY: 'Excessive window blur pattern',
    REPLAY_MISMATCH: 'Keystroke log diverged from server engine',
  },

  /** Plain-language text submission statuses */
  textStatus: {
    PENDING: 'Awaiting steward approval',
    APPROVED: 'Cleared for racing',
    DISABLED: 'Retired by stewards',
    REJECTED: 'Rejected at scrutineering',
  },
};

/**
 * Translate a backend error code into Pit Wall copy.
 * @param {string} [code]
 * @param {string} [fallback]
 * @returns {string}
 */
export function getErrorCopy(code, fallback) {
  if (code && copy.errors[code]) return copy.errors[code];
  return fallback || copy.errors.UNKNOWN;
}

/**
 * Translate a backend anti-cheat reason code into plain words.
 * @param {string} code
 * @returns {string}
 */
export function getReasonCopy(code) {
  return copy.reasons[code] || code;
}
