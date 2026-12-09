import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';

const userSettingsSchema = new mongoose.Schema(
  {
    theme: { type: String, enum: ['night', 'papaya', 'paper', 'contrast'], default: 'night' },
    fontSize: { type: String, enum: ['S', 'M', 'L', 'XL'], default: 'M' },
    sound: { type: Boolean, default: false },
    soundEnabled: { type: Boolean, default: false },
    trackView: { type: String, enum: ['3d', '2d'], default: '3d' },
    carModel: {
      type: String,
      enum: ['formula', 'gt3', 'hypercar', 'interceptor'],
      default: 'formula',
    },
    trackScene: {
      type: String,
      enum: ['suzuka', 'monaco', 'cyber', 'alpine'],
      default: 'suzuka',
    },
    cameraMotion: { type: Boolean, default: true },
    paceNotes: { type: Boolean, default: true },
    calmMode: { type: Boolean, default: false },
  },
  { _id: false }
);

const userStatsSchema = new mongoose.Schema(
  {
    races: { type: Number, default: 0 },
    avgWpm: { type: Number, default: 0 },
    bestWpm: { type: Number, default: 0 },
    avgAcc: { type: Number, default: 0 },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true },
    usernameLower: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['RACER', 'ADMIN'], default: 'RACER', index: true },
    isBanned: { type: Boolean, default: false, index: true },
    bannedReason: { type: String, default: null },
    settings: { type: userSettingsSchema, default: () => ({}) },
    stats: { type: userStatsSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);

export function sanitizeUser(doc) {
  if (!doc) return null;
  const u = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(u._id),
    username: u.username,
    email: u.email,
    role: u.role,
    isBanned: Boolean(u.isBanned),
    banned: Boolean(u.isBanned),
    avgWpm: u.stats?.avgWpm ?? 0,
    bestWpm: u.stats?.bestWpm ?? 0,
    avgAcc: u.stats?.avgAcc ?? 0,
    totalRaces: u.stats?.races ?? 0,
    settings: {
      theme: u.settings?.theme || 'night',
      fontSize: u.settings?.fontSize || 'M',
      soundEnabled: Boolean(u.settings?.soundEnabled ?? u.settings?.sound ?? false),
      calmMode: Boolean(u.settings?.calmMode ?? false),
      trackView: u.settings?.trackView || '3d',
      carModel: u.settings?.carModel || 'formula',
      trackScene: u.settings?.trackScene || 'suzuka',
      cameraMotion: u.settings?.cameraMotion ?? true,
      paceNotes: u.settings?.paceNotes ?? true,
    },
    createdAt: u.createdAt,
  };
}

export function isProfane(text = '') {
  const lower = String(text).toLowerCase();
  return CONSTANTS.PROFANITY_WORDS.some((w) => lower.includes(w));
}
