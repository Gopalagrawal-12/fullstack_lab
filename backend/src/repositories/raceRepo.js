import { RaceModel } from '../models/Race.js';

export function createRaceRepository() {
  return {
    async upsertById(raceId, doc, session = null) {
      return RaceModel.findOneAndUpdate(
        { _id: raceId },
        { $setOnInsert: { _id: raceId, ...doc } },
        { upsert: true, new: true, session }
      );
    },

    async findById(raceId) {
      return RaceModel.findById(raceId).populate('textId', 'body mode difficulty length title');
    },

    async attachClaimedUser({ raceId, guestId, userId, username }, session = null) {
      return RaceModel.updateOne(
        { _id: raceId, 'participants.userId': guestId },
        {
          $set: {
            'participants.$.userId': String(userId),
            'participants.$.username': username,
            'participants.$.isGuest': false,
          },
        },
        { session }
      );
    },
  };
}
