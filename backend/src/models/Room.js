import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['PUBLIC', 'PRIVATE', 'PRACTICE'], default: 'PRIVATE' },
    hostId: { type: String, required: true },
    mode: { type: String, enum: CONSTANTS.MODES, default: 'QUOTES' },
    difficulty: { type: String, enum: CONSTANTS.ROOM_DIFFICULTIES, default: 'ANY' },
    maxPlayers: { type: Number, min: 2, max: 8, default: 4 },
    status: { type: String, enum: CONSTANTS.ROOM_STATUSES, default: 'WAITING' },
    currentRaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Race', default: null },
    bannedUserIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const RoomModel = mongoose.models.Room || mongoose.model('Room', roomSchema);
