import mongoose from 'mongoose';
import { decodeCompactKeys } from '../repositories/keystrokeRepo.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

export function createRaceReadService({ raceRepo, keystrokeRepo }) {
  return {
    async getRaceById(raceId, viewer) {
      if (!mongoose.isValidObjectId(raceId)) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Race not found.' });
      }
      const race = await raceRepo.findById(raceId);
      if (!race) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Race not found.' });
      }

      const isAdmin = viewer?.role === 'ADMIN';
      const viewerId = viewer?.id ? String(viewer.id) : null;
      const validTimes = race.participants
        .filter((p) => !p.dnf && typeof p.timeMs === 'number' && p.timeMs > 0)
        .map((p) => p.timeMs);
      const leaderMs = validTimes.length > 0 ? Math.min(...validTimes) : null;

      const participants = race.participants.map((p) => {
        const isOwner = Boolean(viewerId && p.userId === viewerId);
        const canSeePrivate = isAdmin || isOwner;
        return {
          userId: p.userId,
          username: p.username,
          isGuest: p.isGuest,
          isGhost: p.isGhost,
          rank: p.place,
          place: p.place,
          netWpm: Math.round(p.netWpm),
          grossWpm: canSeePrivate ? Math.round(p.grossWpm * 100) / 100 : undefined,
          acc: Math.round(p.acc * 10) / 10,
          timeMs: p.dnf ? null : p.timeMs,
          gapMs: p.dnf || leaderMs === null ? null : Math.max(0, p.timeMs - leaderMs),
          dnf: p.dnf,
          verified: !p.flagged && !p.dnf,
          flagged: p.flagged,
          ...(canSeePrivate ? { reasons: p.reasons, breakdown: p.breakdown } : {}),
        };
      });

      return {
        raceId: String(race._id),
        code: race.code,
        type: race.type,
        mode: race.mode,
        vsGhost: race.vsGhost,
        startAt: race.startAt,
        endedAt: race.endedAt,
        trackProfileHash: race.trackProfileHash,
        text: race.textId?.body || null,
        results: participants,
        participants,
      };
    },

    async getReplay(raceId, targetUserId, viewer) {
      if (!mongoose.isValidObjectId(raceId)) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Race not found.' });
      }
      const isAdmin = viewer?.role === 'ADMIN';
      const isOwner = viewer?.id && String(viewer.id) === String(targetUserId);
      if (!isAdmin && !isOwner) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          httpStatus: 403,
          message: 'Replay access restricted to participant owner or stewards.',
        });
      }

      const race = await raceRepo.findById(raceId);
      if (!race) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Race not found.' });
      }
      const participant = race.participants.find((p) => p.userId === String(targetUserId));
      if (!participant) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Participant not found.' });
      }

      const ks = await keystrokeRepo.findByRaceAndUser(race._id, targetUserId);
      return {
        raceId: String(race._id),
        userId: participant.userId,
        username: participant.username,
        mode: race.mode,
        text: race.textId?.body || '',
        trackProfile: race.trackProfile || null,
        keys: ks ? decodeCompactKeys(ks.keys) : [],
        result: {
          place: participant.place,
          netWpm: Math.round(participant.netWpm),
          grossWpm: participant.grossWpm,
          acc: Math.round(participant.acc * 10) / 10,
          timeMs: participant.timeMs,
          dnf: participant.dnf,
          flagged: participant.flagged,
          reasons: participant.reasons,
          breakdown: participant.breakdown,
        },
      };
    },
  };
}
