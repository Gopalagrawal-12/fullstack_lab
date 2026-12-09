import { UserModel } from '../models/User.js';

export function createUserRepository() {
  return {
    async create(data) {
      return UserModel.create({
        ...data,
        usernameLower: data.username.toLowerCase(),
        email: data.email.toLowerCase(),
      });
    },

    async findById(id) {
      return UserModel.findById(id);
    },

    async findByEmail(email) {
      return UserModel.findOne({ email: String(email).toLowerCase().trim() });
    },

    async findByUsername(username) {
      return UserModel.findOne({ usernameLower: String(username).toLowerCase().trim() });
    },

    async countActiveAdmins() {
      return UserModel.countDocuments({ role: 'ADMIN', isBanned: false });
    },

    async updateSettings(userId, patch) {
      const updates = {};
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'soundEnabled') {
          updates['settings.soundEnabled'] = v;
          updates['settings.sound'] = v;
        } else if (k === 'sound') {
          updates['settings.sound'] = v;
          updates['settings.soundEnabled'] = v;
        } else {
          updates[`settings.${k}`] = v;
        }
      }
      return UserModel.findByIdAndUpdate(userId, { $set: updates }, { new: true });
    },

    async updateBanStatus(userId, { isBanned, bannedReason = null }) {
      return UserModel.findByIdAndUpdate(
        userId,
        { $set: { isBanned, bannedReason: isBanned ? bannedReason : null } },
        { new: true }
      );
    },

    async updateRole(userId, role) {
      return UserModel.findByIdAndUpdate(userId, { $set: { role } }, { new: true });
    },

    async updateStats(userId, stats) {
      return UserModel.findByIdAndUpdate(userId, { $set: { stats } }, { new: true });
    },

    async listUsers({ search, skip, limit }) {
      const filter = search
        ? {
            $or: [
              { usernameLower: { $regex: escapeRegex(search.toLowerCase()) } },
              { email: { $regex: escapeRegex(search.toLowerCase()) } },
            ],
          }
        : {};
      const [items, total] = await Promise.all([
        UserModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        UserModel.countDocuments(filter),
      ]);
      return { items, total };
    },
  };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
