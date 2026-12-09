import mongoose from 'mongoose';

const claimTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    raceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race', required: true },
    guestId: { type: String, required: true },
    guestName: { type: String, required: true },
    resultId: { type: mongoose.Schema.Types.ObjectId, ref: 'Result', default: null },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    claimedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    claimedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ClaimTokenModel =
  mongoose.models.ClaimToken || mongoose.model('ClaimToken', claimTokenSchema);
