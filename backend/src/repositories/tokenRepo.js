import { RefreshTokenModel } from '../models/RefreshToken.js';
import { ClaimTokenModel } from '../models/ClaimToken.js';

export function createTokenRepository() {
  return {
    async createRefresh(data) {
      return RefreshTokenModel.create(data);
    },

    async findRefreshByHash(tokenHash) {
      return RefreshTokenModel.findOne({ tokenHash });
    },

    async markRefreshReplaced(id, replacedByHash) {
      return RefreshTokenModel.findByIdAndUpdate(
        id,
        { $set: { revokedAt: new Date(), replacedBy: replacedByHash } },
        { new: true }
      );
    },

    async revokeFamily(familyId) {
      return RefreshTokenModel.updateMany(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    },

    async revokeAllForUser(userId) {
      return RefreshTokenModel.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    },

    async createClaim(data) {
      return ClaimTokenModel.create(data);
    },

    /**
     * Atomically consume a single-use guest claim token if unexpired and unclaimed.
     */
    async consumeClaim(tokenHash, userId) {
      return ClaimTokenModel.findOneAndUpdate(
        {
          tokenHash,
          claimedAt: null,
          expiresAt: { $gt: new Date() },
        },
        {
          $set: { claimedBy: userId, claimedAt: new Date() },
        },
        { new: true }
      );
    },
  };
}
