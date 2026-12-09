import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';

const participantSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    username: { type: String, required: true },
    isGuest: { type: Boolean, default: false },
    isGhost: { type: Boolean, default: false },
    place: { type: Number, default: null },
    netWpm: { type: Number, default: 0 },
    grossWpm: { type: Number, default: 0 },
    acc: { type: Number, default: 0 },
    timeMs: { type: Number, default: 0 },
    dnf: { type: Boolean, default: false },
    flagged: { type: Boolean, default: false },
    reasons: { type: [String], default: [] },
    breakdown: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const raceSchema = new mongoose.Schema(
  {
    roomId: { type: String, default: null },
    code: { type: String, required: true },
    type: { type: String, enum: ['PUBLIC', 'PRIVATE', 'PRACTICE'], required: true },
    textId: { type: mongoose.Schema.Types.ObjectId, ref: 'Text', required: true },
    mode: { type: String, enum: CONSTANTS.MODES, required: true },
    startAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    vsGhost: { type: Boolean, default: false },
    trackProfileHash: { type: String, default: '' },
    trackProfile: { type: mongoose.Schema.Types.Mixed, default: null },
    participants: { type: [participantSchema], default: [] },
  },
  { timestamps: true }
);

raceSchema.index({ 'participants.userId': 1, startAt: -1 });

export const RaceModel = mongoose.models.Race || mongoose.model('Race', raceSchema);
