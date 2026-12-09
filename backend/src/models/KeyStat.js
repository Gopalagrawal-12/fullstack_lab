import mongoose from 'mongoose';

const keyStatSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    key: { type: String, required: true },
    presses: { type: Number, default: 0 },
    errors: { type: Number, default: 0 },
  },
  { timestamps: true, suppressReservedKeysWarning: true }
);

keyStatSchema.index({ userId: 1, key: 1 }, { unique: true });

export const KeyStatModel =
  mongoose.models.KeyStat || mongoose.model('KeyStat', keyStatSchema);
