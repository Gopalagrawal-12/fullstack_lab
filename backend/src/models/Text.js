import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';

const topRunSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    username: String,
    netWpm: Number,
    raceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race' },
    keystrokeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Keystroke' },
  },
  { _id: false }
);

const textSchema = new mongoose.Schema(
  {
    body: { type: String, required: true },
    bodyHash: { type: String, required: true, unique: true },
    mode: { type: String, enum: CONSTANTS.MODES, required: true, index: true },
    title: { type: String, trim: true, default: '' },
    source: { type: String, trim: true, default: '' },
    length: { type: Number, required: true },
    difficulty: { type: String, enum: CONSTANTS.DIFFICULTIES, required: true, index: true },
    status: { type: String, enum: CONSTANTS.TEXT_STATUSES, default: 'PENDING', index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    timesRaced: { type: Number, default: 0 },
    topRun: { type: topRunSchema, default: null },
  },
  { timestamps: true }
);

export const TextModel = mongoose.models.Text || mongoose.model('Text', textSchema);

export function toTextMetadata(doc) {
  const t = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(t._id),
    mode: t.mode,
    title: t.title || t.source || `Sector ${String(t._id).slice(-6)}`,
    source: t.source || '',
    length: t.length,
    charCount: t.length,
    difficulty: t.difficulty,
    status: t.status,
    timesRaced: t.timesRaced || 0,
    createdAt: t.createdAt,
  };
}
