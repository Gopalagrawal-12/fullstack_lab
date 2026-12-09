import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';

const flagSchema = new mongoose.Schema(
  {
    raceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race', required: true },
    userId: { type: String, required: true },
    username: { type: String, default: '' },
    reasons: { type: [String], default: [] },
    scores: { type: mongoose.Schema.Types.Mixed, default: {} },
    configSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: CONSTANTS.FLAG_STATUSES, default: 'OPEN', index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    note: { type: String, default: '' },
  },
  { timestamps: true }
);

flagSchema.index({ raceId: 1, userId: 1 }, { unique: true });

export const FlagModel = mongoose.models.Flag || mongoose.model('Flag', flagSchema);
