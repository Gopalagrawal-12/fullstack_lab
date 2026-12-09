import { RoomModel } from '../models/Room.js';

export function createRoomRepository() {
  return {
    async createPrivate(data) {
      return RoomModel.create({ ...data, type: 'PRIVATE' });
    },

    async findByCode(code) {
      return RoomModel.findOne({ code: String(code).toUpperCase().trim() });
    },

    async updateByCode(code, patch) {
      return RoomModel.findOneAndUpdate(
        { code: String(code).toUpperCase().trim() },
        { $set: patch },
        { new: true }
      );
    },

    async addBan(code, userId) {
      return RoomModel.findOneAndUpdate(
        { code: String(code).toUpperCase().trim() },
        { $addToSet: { bannedUserIds: String(userId) } },
        { new: true }
      );
    },
  };
}
