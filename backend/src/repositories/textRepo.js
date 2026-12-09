import { TextModel } from '../models/Text.js';

export function createTextRepository() {
  return {
    async create(data) {
      return TextModel.create(data);
    },

    async findById(id) {
      return TextModel.findById(id);
    },

    async findByHash(bodyHash) {
      return TextModel.findOne({ bodyHash });
    },

    /**
     * Strict D1 metadata-only query: NEVER selects `body` or `bodyHash`.
     */
    async listActiveMetadata({ mode, difficulty, search, skip, limit, sortField, sortOrder }) {
      const filter = { status: 'ACTIVE' };
      if (mode) filter.mode = mode;
      if (difficulty) filter.difficulty = difficulty;
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
          { title: { $regex: escaped, $options: 'i' } },
          { source: { $regex: escaped, $options: 'i' } },
        ];
      }

      const [items, total] = await Promise.all([
        TextModel.find(filter)
          .select('-body -bodyHash')
          .sort({ [sortField]: sortOrder })
          .skip(skip)
          .limit(limit),
        TextModel.countDocuments(filter),
      ]);
      return { items, total };
    },

    async listBySubmitter(userId) {
      return TextModel.find({ submittedBy: userId }).sort({ createdAt: -1 }).limit(100);
    },

    async listAdmin({ status, mode, skip, limit }) {
      const filter = {};
      if (status) filter.status = status;
      if (mode) filter.mode = mode;
      const [items, total] = await Promise.all([
        TextModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        TextModel.countDocuments(filter),
      ]);
      return { items, total };
    },

    async updateById(id, patch) {
      return TextModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
    },

    async incrementTimesRaced(id) {
      return TextModel.findByIdAndUpdate(id, { $inc: { timesRaced: 1 } });
    },

    async updateTopRun(id, topRun) {
      return TextModel.findByIdAndUpdate(id, { $set: { topRun } }, { new: true });
    },

    async pickRandomActive(mode, excludeIds = [], difficulty = 'ANY') {
      const base = { status: 'ACTIVE', mode };
      if (difficulty && difficulty !== 'ANY') {
        base.difficulty = String(difficulty).toUpperCase();
      }
      const filter = { ...base };
      if (excludeIds.length > 0) {
        filter._id = { $nin: excludeIds };
      }
      let pool = await TextModel.find(filter).limit(50);
      if (pool.length === 0 && excludeIds.length > 0) {
        pool = await TextModel.find(base).limit(50);
      }
      if (pool.length === 0 && base.difficulty) {
        // Fallback to any difficulty in the mode if none matched cleanly
        pool = await TextModel.find({ status: 'ACTIVE', mode }).limit(50);
      }
      if (pool.length === 0) return null;
      return pool[Math.floor(Math.random() * pool.length)];
    },
  };
}
