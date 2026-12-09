import mongoose from 'mongoose';

const keystrokeSchema = new mongoose.Schema(
  {
    raceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race', required: true },
    userId: { type: String, required: true },
    /** Compact tuples: [[charCode | -1(Backspace) | -2(Enter), tMs], ...] */
    keys: { type: [[Number]], default: [] },
    checksum: { type: String, required: true },
    perSecond: { type: [Number], default: [] },
    expiresAt: { type: Date, default: null, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true }
);

keystrokeSchema.index({ raceId: 1, userId: 1 }, { unique: true });

export const KeystrokeModel =
  mongoose.models.Keystroke || mongoose.model('Keystroke', keystrokeSchema);
