import mongoose from 'mongoose';

const personalBestSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    textId: { type: mongoose.Schema.Types.ObjectId, ref: 'Text', required: true },
    mode: { type: String, required: true },
    netWpm: { type: Number, required: true },
    raceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race', required: true },
    keystrokeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Keystroke', default: null },
  },
  { timestamps: true }
);

personalBestSchema.index({ userId: 1, textId: 1 }, { unique: true });

export const PersonalBestModel =
  mongoose.models.PersonalBest || mongoose.model('PersonalBest', personalBestSchema);
