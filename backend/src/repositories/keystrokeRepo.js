import crypto from 'node:crypto';
import { CONSTANTS } from '../config/constants.js';
import { KeystrokeModel } from '../models/Keystroke.js';

export function encodeCompactKeys(keys = []) {
  return keys.map((ev) => {
    let code;
    if (ev.k === 'Backspace') code = CONSTANTS.RESERVED_BACKSPACE_CODE;
    else if (ev.k === 'Enter' || ev.k === '\n') code = CONSTANTS.RESERVED_ENTER_CODE;
    else code = String(ev.k).charCodeAt(0);
    return [code, Math.round(ev.t)];
  });
}

export function decodeCompactKeys(compact = []) {
  return compact.map(([code, t]) => {
    let k;
    if (code === CONSTANTS.RESERVED_BACKSPACE_CODE) k = 'Backspace';
    else if (code === CONSTANTS.RESERVED_ENTER_CODE) k = 'Enter';
    else k = String.fromCharCode(code);
    return { k, t };
  });
}

export function createKeystrokeRepository() {
  return {
    async upsertCompact({ raceId, userId, keys, perSecond, expiresAt }, session = null) {
      const compact = encodeCompactKeys(keys);
      const checksum = crypto.createHash('sha256').update(JSON.stringify(compact)).digest('hex');
      return KeystrokeModel.findOneAndUpdate(
        { raceId, userId: String(userId) },
        {
          $setOnInsert: {
            raceId,
            userId: String(userId),
            keys: compact,
            checksum,
            perSecond,
            expiresAt,
          },
        },
        { upsert: true, new: true, session }
      );
    },

    async findByRaceAndUser(raceId, userId) {
      return KeystrokeModel.findOne({ raceId, userId: String(userId) });
    },

    async findById(id) {
      return KeystrokeModel.findById(id);
    },

    async setRetention(raceId, userId, expiresAt, session = null) {
      return KeystrokeModel.updateOne(
        { raceId, userId: String(userId) },
        { $set: { expiresAt } },
        { session }
      );
    },

    async attachClaimedUser({ raceId, guestId, userId }, session = null) {
      return KeystrokeModel.updateOne(
        { raceId, userId: guestId },
        { $set: { userId: String(userId) } },
        { session }
      );
    },
  };
}
