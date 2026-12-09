import { CONSTANTS } from '../config/constants.js';
import { normalizeMode } from '../domain/textRules.js';
import { getPeriodStartUTC } from '../domain/timeWindows.js';
import { ResultModel } from '../models/Result.js';
import { UserModel } from '../models/User.js';

function normalizePeriod(raw = 'daily') {
  const clean = String(raw || 'daily').toLowerCase().trim();
  if (clean === 'all-time' || clean === 'alltime') return 'alltime';
  if (clean === 'weekly') return 'weekly';
  return 'daily';
}

export function createLeaderboardService({ nowFn = () => Date.now() } = {}) {
  /** @type {Map<string, { expiresAt: number, rows: any[] }>} */
  const cache = new Map();

  function invalidate() {
    cache.clear();
  }

  /**
   * Compute full ranked list for `(period, mode)` enforcing D10:
   * - Minimum 10 unflagged finished races in that mode (all-time)
   * - Excludes guests, DNFs, flagged, vsGhost, and banned users
   * - Ranks by best netWpm in window, tie-break acc desc, achievedAt asc
   */
  async function computeRankedBoard(period, mode) {
    const key = `${period}:${mode}`;
    const now = nowFn();
    const cached = cache.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.rows;
    }

    // 1. Find eligible userIds with >= 10 clean finished all-time races in `mode`
    const eligibleAgg = await ResultModel.aggregate([
      {
        $match: {
          mode,
          isGuest: false,
          flagged: false,
          dnf: false,
          vsGhost: false,
          excludedReason: null,
        },
      },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
      { $match: { count: { $gte: CONSTANTS.LEADERBOARD_MIN_RACES } } },
    ]);

    const eligibleIds = eligibleAgg.map((e) => e._id);
    if (eligibleIds.length === 0) {
      cache.set(key, { expiresAt: now + CONSTANTS.LEADERBOARD_CACHE_TTL_MS, rows: [] });
      return [];
    }

    // Filter out any banned users
    const activeUsers = await UserModel.find({
      _id: { $in: eligibleIds },
      isBanned: false,
    }).select('_id username');
    const activeSet = new Set(activeUsers.map((u) => String(u._id)));
    const activeIds = Array.from(activeSet);
    if (activeIds.length === 0) {
      cache.set(key, { expiresAt: now + CONSTANTS.LEADERBOARD_CACHE_TTL_MS, rows: [] });
      return [];
    }

    // 2. Find each eligible user's best result in the IST period window
    const periodStart = getPeriodStartUTC(period, now);
    const windowMatch = {
      userId: { $in: activeIds },
      mode,
      isGuest: false,
      flagged: false,
      dnf: false,
      vsGhost: false,
      excludedReason: null,
      ...(periodStart ? { createdAt: { $gte: periodStart } } : {}),
    };

    const bestRows = await ResultModel.aggregate([
      { $match: windowMatch },
      { $sort: { netWpm: -1, acc: -1, createdAt: 1 } },
      {
        $group: {
          _id: '$userId',
          username: { $first: '$username' },
          raceId: { $first: '$raceId' },
          netWpm: { $first: '$netWpm' },
          acc: { $first: '$acc' },
          timeMs: { $first: '$timeMs' },
          achievedAt: { $first: '$createdAt' },
        },
      },
      { $sort: { netWpm: -1, acc: -1, achievedAt: 1 } },
    ]);

    const ranked = bestRows.map((r, idx) => ({
      rank: idx + 1,
      userId: r._id,
      username: r.username,
      raceId: String(r.raceId),
      netWpm: Math.round(r.netWpm),
      rawNetWpm: r.netWpm,
      acc: Math.round(r.acc * 10) / 10,
      timeMs: r.timeMs,
      achievedAt: r.achievedAt,
      gapMs: null,
    }));

    cache.set(key, { expiresAt: now + CONSTANTS.LEADERBOARD_CACHE_TTL_MS, rows: ranked });
    return ranked;
  }

  return {
    invalidate,

    async getPage({ period: rawPeriod, mode: rawMode, page = 1, limit = 25 }) {
      const period = normalizePeriod(rawPeriod);
      const mode = normalizeMode(rawMode || 'QUOTES');
      const all = await computeRankedBoard(period, mode);
      const total = all.length;
      const skip = (page - 1) * limit;
      return { items: all.slice(skip, skip + limit), total };
    },

    async getMyRank({ userId, period: rawPeriod, mode: rawMode }) {
      const period = normalizePeriod(rawPeriod);
      const mode = normalizeMode(rawMode || 'QUOTES');
      const all = await computeRankedBoard(period, mode);
      const idx = all.findIndex((r) => r.userId === String(userId));

      if (idx === -1) {
        const cleanCount = await ResultModel.countDocuments({
          userId: String(userId),
          mode,
          isGuest: false,
          flagged: false,
          dnf: false,
          vsGhost: false,
          excludedReason: null,
        });
        return {
          me: null,
          neighbors: [],
          cleanRacesInMode: cleanCount,
          requiredRaces: CONSTANTS.LEADERBOARD_MIN_RACES,
        };
      }

      const start = Math.max(0, idx - 2);
      const end = Math.min(all.length, idx + 3);
      return {
        me: all[idx],
        neighbors: all.slice(start, end),
      };
    },

    async getHomeSummary({ mode: rawMode, roomManager }) {
      const mode = normalizeMode(rawMode || 'QUOTES');
      const top = await computeRankedBoard('daily', mode);
      const rooms = roomManager ? roomManager.listRooms() : [];
      let liveRacers = 0;
      for (const rm of rooms) {
        liveRacers += rm.participants.filter((p) => !p.isGhost && p.connected).length;
      }
      return {
        mode,
        liveRacers,
        todayTop5: top.slice(0, 5),
      };
    },
  };
}
