import { PersonalBestModel } from '../models/PersonalBest.js';
import { ResultModel } from '../models/Result.js';
import { KeystrokeModel } from '../models/Keystroke.js';
import { KeyStatModel } from '../models/KeyStat.js';
import { FlagModel } from '../models/Flag.js';

export function createPersonalBestRepository() {
  return {
    async findByUserAndText(userId, textId) {
      return PersonalBestModel.findOne({ userId: String(userId), textId });
    },

    async upsertBest({ userId, textId, mode, netWpm, raceId, keystrokeId }, session = null) {
      return PersonalBestModel.findOneAndUpdate(
        { userId: String(userId), textId },
        { $set: { mode, netWpm, raceId, keystrokeId } },
        { upsert: true, new: true, session }
      );
    },

    async listByUser(userId) {
      const rows = await PersonalBestModel.find({ userId: String(userId) }).sort({ netWpm: -1 });
      return rows.map((r) => ({
        mode: r.mode,
        textId: String(r.textId),
        netWpm: Math.round(r.netWpm),
        raceId: String(r.raceId),
      }));
    },

    async recomputeForUserAndText(userId, textId, session = null) {
      const best = await ResultModel.findOne({
        userId: String(userId),
        textId,
        flagged: false,
        dnf: false,
      })
        .sort({ netWpm: -1, createdAt: 1 })
        .session(session);

      if (!best) {
        await PersonalBestModel.deleteOne({ userId: String(userId), textId }, { session });
        return null;
      }
      const ks = await KeystrokeModel.findOne({ raceId: best.raceId, userId: String(userId) }).session(
        session
      );
      return PersonalBestModel.findOneAndUpdate(
        { userId: String(userId), textId },
        {
          $set: {
            mode: best.mode,
            netWpm: best.netWpm,
            raceId: best.raceId,
            keystrokeId: ks?._id || null,
          },
        },
        { upsert: true, new: true, session }
      );
    },
  };
}

export function createKeyStatRepository() {
  return {
    async bulkIncrement(userId, keyStatsMap = {}, session = null) {
      const entries = Object.entries(keyStatsMap);
      if (entries.length === 0) return;
      const ops = entries.map(([key, val]) => ({
        updateOne: {
          filter: { userId: String(userId), key },
          update: {
            $inc: { presses: val.presses || 0, errors: val.errors || 0 },
          },
          upsert: true,
        },
      }));
      await KeyStatModel.bulkWrite(ops, { session });
    },

    async getMapForUser(userId) {
      const docs = await KeyStatModel.find({ userId: String(userId) });
      const out = {};
      for (const d of docs) {
        out[d.key] = { presses: d.presses, errors: d.errors };
      }
      return out;
    },
  };
}

export function createFlagRepository() {
  return {
    async upsertOpen(doc, session = null) {
      return FlagModel.findOneAndUpdate(
        { raceId: doc.raceId, userId: String(doc.userId) },
        { $setOnInsert: doc },
        { upsert: true, new: true, session }
      );
    },

    async findById(id) {
      return FlagModel.findById(id);
    },

    async list({ status, skip, limit }) {
      const filter = status ? { status } : {};
      const [items, total] = await Promise.all([
        FlagModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        FlagModel.countDocuments(filter),
      ]);
      return { items, total };
    },

    async updateDecision(id, { status, reviewedBy, note }, session = null) {
      return FlagModel.findByIdAndUpdate(
        id,
        { $set: { status, reviewedBy, reviewedAt: new Date(), note: note || '' } },
        { new: true, session }
      );
    },
  };
}
