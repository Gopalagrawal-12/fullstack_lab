import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';

const resultSchema = new mongoose.Schema(
  {
    raceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race', required: true },
    userId: { type: String, required: true },
    username: { type: String, required: true },
    isGuest: { type: Boolean, default: false },
    textId: { type: mongoose.Schema.Types.ObjectId, ref: 'Text', required: true },
    mode: { type: String, enum: CONSTANTS.MODES, required: true },
    netWpm: { type: Number, required: true },
    grossWpm: { type: Number, required: true },
    acc: { type: Number, required: true },
    timeMs: { type: Number, required: true },
    dnf: { type: Boolean, default: false },
    flagged: { type: Boolean, default: false },
    vsGhost: { type: Boolean, default: false },
    excludedReason: { type: String, default: null },
    achievedDayIST: { type: String, required: true },
  },
  { timestamps: true }
);

resultSchema.index({ raceId: 1, userId: 1 }, { unique: true });
resultSchema.index({ mode: 1, flagged: 1, dnf: 1, createdAt: -1, netWpm: -1 });
resultSchema.index({ userId: 1, createdAt: -1 });

export const ResultModel = mongoose.models.Result || mongoose.model('Result', resultSchema);
