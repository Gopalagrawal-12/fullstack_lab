import { ResultModel } from '../models/Result.js';

export function createResultRepository() {
  return {
    async upsertResult(doc, session = null) {
      return ResultModel.findOneAndUpdate(
        { raceId: doc.raceId, userId: doc.userId },
        { $setOnInsert: doc },
        { upsert: true, new: true, session }
      );
    },

    async setFlagged(raceId, userId, flagged, session = null) {
      return ResultModel.findOneAndUpdate(
        { raceId, userId: String(userId) },
        { $set: { flagged, excludedReason: flagged ? 'FLAGGED' : null } },
        { new: true, session }
      );
    },

    async setUserBannedExclusion(userId, banned) {
      return ResultModel.updateMany(
        { userId: String(userId) },
        { $set: { excludedReason: banned ? 'BANNED' : null } }
      );
    },

    async attachClaimedUser({ raceId, guestId, userId, username }, session = null) {
      return ResultModel.findOneAndUpdate(
        { raceId, userId: guestId },
        { $set: { userId: String(userId), username, isGuest: false } },
        { new: true, session }
      );
    },

    async listByUser(userId, { skip, limit, sortField = 'createdAt', sortOrder = -1 }) {
      const uid = String(userId);
      const filter = { userId: uid, flagged: false };
      const [items, total] = await Promise.all([
        ResultModel.find(filter)
          .populate('textId', 'title source mode')
          .sort({ [sortField]: sortOrder })
          .skip(skip)
          .limit(limit),
        ResultModel.countDocuments(filter),
      ]);
      return {
        items: items.map((r) => ({
          raceId: String(r.raceId),
          mode: r.mode,
          textTitle: r.textId?.title || r.textId?.source || null,
          netWpm: Math.round(r.netWpm),
          acc: Math.round(r.acc * 10) / 10,
          timeMs: r.timeMs,
          dnf: r.dnf,
          createdAt: r.createdAt,
        })),
        total,
      };
    },

    async getTrendByUser(userId, limit = 30) {
      const rows = await ResultModel.find({ userId: String(userId), flagged: false, dnf: false })
        .sort({ createdAt: -1 })
        .limit(limit);
      return rows.reverse().map((r) => ({
        date: r.achievedDayIST,
        netWpm: Math.round(r.netWpm),
        acc: Math.round(r.acc * 10) / 10,
      }));
    },

    async getModeBreakdownByUser(userId) {
      const rows = await ResultModel.aggregate([
        { $match: { userId: String(userId), flagged: false, dnf: false } },
        {
          $group: {
            _id: '$mode',
            races: { $sum: 1 },
            avgWpm: { $avg: '$netWpm' },
            bestWpm: { $max: '$netWpm' },
          },
        },
      ]);
      return rows.map((r) => ({
        mode: r._id,
        races: r.races,
        avgWpm: Math.round(r.avgWpm * 10) / 10,
        bestWpm: Math.round(r.bestWpm),
      }));
    },

    /**
     * Recompute denormalized User.stats idempotently from clean finished results.
     */
    async computeUserAggregateStats(userId) {
      const rows = await ResultModel.aggregate([
        { $match: { userId: String(userId), flagged: false, dnf: false } },
        {
          $group: {
            _id: null,
            races: { $sum: 1 },
            avgWpm: { $avg: '$netWpm' },
            bestWpm: { $max: '$netWpm' },
            avgAcc: { $avg: '$acc' },
          },
        },
      ]);
      if (rows.length === 0) return { races: 0, avgWpm: 0, bestWpm: 0, avgAcc: 0 };
      const s = rows[0];
      return {
        races: s.races,
        avgWpm: Math.round(s.avgWpm * 10) / 10,
        bestWpm: Math.round(s.bestWpm),
        avgAcc: Math.round(s.avgAcc * 10) / 10,
      };
    },
  };
}
