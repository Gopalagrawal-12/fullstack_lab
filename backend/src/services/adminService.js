import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';
import { sanitizeUser } from '../models/User.js';
import { RaceModel } from '../models/Race.js';
import { TextModel } from '../models/Text.js';
import { ResultModel } from '../models/Result.js';
import { KeystrokeModel } from '../models/Keystroke.js';
import { decodeCompactKeys } from '../repositories/keystrokeRepo.js';
import { runAtomicOrIdempotent } from '../repositories/persistenceTx.js';
import { serializeRoomState } from '../realtime/roomManager.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

export function createAdminService({
  userRepo,
  tokenRepo,
  textService,
  flagRepo,
  raceRepo,
  resultRepo,
  keystrokeRepo,
  pbRepo,
  keyStatRepo,
  roomManager,
  metricsService,
  getSocketCtx,
  onLeaderboardInvalidate,
}) {
  async function setUserBan(targetUserId, isBanned, adminId, reason = 'Stewards ruling') {
    const target = await userRepo.findById(targetUserId);
    if (!target) {
      throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'User not found.' });
    }
    if (isBanned && String(target._id) === String(adminId)) {
      throw new AppError({
        code: ERROR_CODES.SELF_BAN_FORBIDDEN,
        httpStatus: 403,
        message: 'Steward cannot ban their own account.',
      });
    }
    if (isBanned && target.role === 'ADMIN') {
      const adminCount = await userRepo.countActiveAdmins();
      if (adminCount <= 1) {
        throw new AppError({
          code: ERROR_CODES.LAST_ADMIN_FORBIDDEN,
          httpStatus: 403,
          message: 'Cannot ban the last remaining active admin.',
        });
      }
    }

    const updated = await userRepo.updateBanStatus(target._id, {
      isBanned,
      bannedReason: isBanned ? reason : null,
    });

    if (isBanned) {
      await tokenRepo.revokeAllForUser(target._id);
      getSocketCtx()?.kickBannedUser(String(target._id));
    }
    await resultRepo.setUserBannedExclusion(target._id, isBanned);
    onLeaderboardInvalidate?.();
    return sanitizeUser(updated);
  }

  async function setUserRole(targetUserId, role, adminId) {
    const target = await userRepo.findById(targetUserId);
    if (!target) {
      throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'User not found.' });
    }
    if (role !== 'ADMIN' && target.role === 'ADMIN') {
      if (String(target._id) === String(adminId)) {
        throw new AppError({
          code: ERROR_CODES.LAST_ADMIN_FORBIDDEN,
          httpStatus: 403,
          message: 'Steward cannot demote their own active admin role.',
        });
      }
      const adminCount = await userRepo.countActiveAdmins();
      if (adminCount <= 1) {
        throw new AppError({
          code: ERROR_CODES.LAST_ADMIN_FORBIDDEN,
          httpStatus: 403,
          message: 'Cannot demote the last remaining active admin.',
        });
      }
    }
    const updated = await userRepo.updateRole(target._id, role);
    return sanitizeUser(updated);
  }

  return {
    setUserBan,
    setUserRole,

    async listUsers({ search, skip, limit }) {
      const { items, total } = await userRepo.listUsers({ search, skip, limit });
      return { items: items.map(sanitizeUser), total };
    },

    async listFlags({ status, skip, limit }) {
      const { items, total } = await flagRepo.list({ status, skip, limit });
      const raceIds = [...new Set(items.map((f) => String(f.raceId)))];
      const races = raceIds.length
        ? await RaceModel.find({ _id: { $in: raceIds } }).select('mode participants.userId participants.netWpm')
        : [];
      const raceMap = new Map(races.map((r) => [String(r._id), r]));

      return {
        items: items.map((f) => {
          const race = raceMap.get(String(f.raceId));
          const p = race?.participants?.find((row) => row.userId === f.userId);
          return {
            id: String(f._id),
            raceId: String(f.raceId),
            userId: f.userId,
            username: f.username,
            mode: race?.mode || 'QUOTES',
            netWpm: p ? Math.round(p.netWpm) : null,
            reasons: f.reasons,
            scores: f.scores,
            status: f.status,
            note: f.note,
            createdAt: f.createdAt,
          };
        }),
        total,
      };
    },

    async getFlagDetail(flagId) {
      if (!mongoose.isValidObjectId(flagId)) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Flag not found.' });
      }
      const flag = await flagRepo.findById(flagId);
      if (!flag) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Flag not found.' });
      }

      const [race, ks] = await Promise.all([
        raceRepo.findById(flag.raceId),
        keystrokeRepo.findByRaceAndUser(flag.raceId, flag.userId),
      ]);

      const participant = race?.participants?.find((p) => p.userId === flag.userId) || null;
      return {
        id: String(flag._id),
        raceId: String(flag.raceId),
        userId: flag.userId,
        username: flag.username || participant?.username || flag.userId,
        status: flag.status,
        reasons: flag.reasons,
        scores: flag.scores,
        configSnapshot: flag.configSnapshot,
        note: flag.note,
        mode: race?.mode || 'QUOTES',
        text: race?.textId?.body || '',
        trackProfile: race?.trackProfile || null,
        keys: ks ? decodeCompactKeys(ks.keys) : [],
        perSecond: ks?.perSecond || participant?.breakdown?.perSecond || [],
        breakdown: participant?.breakdown || null,
        netWpm: participant ? Math.round(participant.netWpm) : null,
      };
    },

    async resolveFlag(flagId, { action, status, ban, banUser, note, adminId }) {
      if (!mongoose.isValidObjectId(flagId)) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Flag not found.' });
      }
      const flag = await flagRepo.findById(flagId);
      if (!flag) {
        throw new AppError({ code: ERROR_CODES.NOT_FOUND, httpStatus: 404, message: 'Flag not found.' });
      }

      const normalizedDecision =
        action === 'DISMISS' || status === 'DISMISSED' ? 'DISMISSED' : 'CONFIRMED';
      const isDismissed = normalizedDecision === 'DISMISSED';
      const defaultExpires = new Date(
        Date.now() + CONSTANTS.KEYSTROKE_RETENTION_DAYS * 86_400_000
      );

      await runAtomicOrIdempotent(async (session) => {
        await flagRepo.updateDecision(
          flag._id,
          { status: normalizedDecision, reviewedBy: adminId, note },
          session
        );

        await RaceModel.updateOne(
          { _id: flag.raceId, 'participants.userId': flag.userId },
          { $set: { 'participants.$.flagged': !isDismissed } },
          { session }
        );

        await resultRepo.setFlagged(flag.raceId, flag.userId, !isDismissed, session);

        const race = await raceRepo.findById(flag.raceId);
        const participant = race?.participants?.find((p) => p.userId === flag.userId);
        const isRegistered = mongoose.isValidObjectId(flag.userId);

        if (isDismissed && race && participant && isRegistered && !participant.dnf) {
          // Recompute PB and topRun and restore keystats/stats
          const pb = await pbRepo.recomputeForUserAndText(flag.userId, race.textId._id || race.textId, session);
          const isPb = pb && String(pb.raceId) === String(race._id);
          await keystrokeRepo.setRetention(
            flag.raceId,
            flag.userId,
            isPb ? null : defaultExpires,
            session
          );

          // Recompute text topRun from best unflagged result
          const bestOnText = await ResultModel.findOne({
            textId: race.textId._id || race.textId,
            isGuest: false,
            flagged: false,
            dnf: false,
          })
            .sort({ netWpm: -1, createdAt: 1 })
            .session(session);
          if (bestOnText) {
            const topKs = await KeystrokeModel.findOne({
              raceId: bestOnText.raceId,
              userId: bestOnText.userId,
            }).session(session);
            await TextModel.findByIdAndUpdate(
              race.textId._id || race.textId,
              {
                $set: {
                  topRun: {
                    userId: new mongoose.Types.ObjectId(bestOnText.userId),
                    username: bestOnText.username,
                    netWpm: bestOnText.netWpm,
                    raceId: bestOnText.raceId,
                    keystrokeId: topKs?._id || null,
                  },
                },
              },
              { session }
            );
          }

          if (participant.breakdown?.keyStats) {
            await keyStatRepo.bulkIncrement(flag.userId, participant.breakdown.keyStats, session);
          }
        } else {
          // Confirmed flag: restore 30-day TTL on keystrokes
          await keystrokeRepo.setRetention(flag.raceId, flag.userId, defaultExpires, session);
        }

        if (isRegistered) {
          const stats = await resultRepo.computeUserAggregateStats(flag.userId);
          await userRepo.updateStats(flag.userId, stats);
        }
      });

      if (!isDismissed && (ban || banUser) && mongoose.isValidObjectId(flag.userId)) {
        await setUserBan(flag.userId, true, adminId, note || 'Confirmed anti-cheat violation');
      }

      onLeaderboardInvalidate?.();
      return { id: String(flag._id), status: normalizedDecision };
    },

    listTexts: (opts) => textService.adminList(opts),
    createText: (opts) => textService.adminCreate(opts),
    updateText: (id, patch) => textService.adminUpdate(id, patch),

    getLiveRooms() {
      const rooms = roomManager.listRooms().map((r) => ({
        ...serializeRoomState(r),
        playerCount: r.participants.filter((p) => !p.isGhost).length,
      }));
      return { rooms };
    },

    getMetrics() {
      return metricsService.snapshot({ io: getSocketCtx()?.io, roomManager });
    },
  };
}
