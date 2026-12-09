import mongoose from 'mongoose';
import { CONSTANTS } from '../config/constants.js';
import { getDayKeyIST } from '../domain/timeWindows.js';
import { runAtomicOrIdempotent } from '../repositories/persistenceTx.js';
import { logger } from '../utils/logger.js';

export function createResultService({
  raceRepo,
  resultRepo,
  keystrokeRepo,
  pbRepo,
  keyStatRepo,
  flagRepo,
  textRepo,
  userRepo,
  authService,
  onLeaderboardInvalidate,
}) {
  return {
    /**
     * Persist race, per-human results, compact keystrokes (D17 TTL), PBs, topRun,
     * keyStats, User.stats, Flags, and guest ClaimTokens idempotently keyed by raceId.
     */
    async persistFinishedRace({
      raceId,
      room,
      textDoc,
      trackProfile,
      startAt,
      endedAt,
      vsGhost,
      gradedParticipants,
    }) {
      const raceObjId = new mongoose.Types.ObjectId(raceId);
      const dayIST = getDayKeyIST(endedAt);
      const defaultExpires = new Date(endedAt + CONSTANTS.KEYSTROKE_RETENTION_DAYS * 86_400_000);

      /** @type {Record<string, { claimToken?: string, isPersonalBest?: boolean }>} */
      const extraPerUser = {};

      await runAtomicOrIdempotent(async (session) => {
        await raceRepo.upsertById(
          raceObjId,
          {
            roomId: room.id,
            code: room.code,
            type: room.type,
            textId: textDoc._id,
            mode: room.mode,
            startAt: new Date(startAt),
            endedAt: new Date(endedAt),
            vsGhost,
            trackProfileHash: trackProfile.hash,
            trackProfile,
            participants: gradedParticipants.map((p) => ({
              userId: p.userId,
              username: p.username,
              isGuest: p.isGuest,
              isGhost: p.isGhost,
              place: p.place,
              netWpm: p.score.netWpm,
              grossWpm: p.score.grossWpm,
              acc: p.score.accuracy,
              timeMs: p.score.finishT,
              dnf: p.score.dnf,
              flagged: p.anticheat.flagged,
              reasons: p.anticheat.reasons,
              breakdown: p.breakdown,
            })),
          },
          session
        );

        await textRepo.incrementTimesRaced(textDoc._id);

        for (const p of gradedParticipants) {
          if (p.isGhost) continue;

          const expiresAt = p.anticheat.flagged ? null : defaultExpires;
          const ksDoc = await keystrokeRepo.upsertCompact(
            {
              raceId: raceObjId,
              userId: p.userId,
              keys: p.keys,
              perSecond: p.breakdown.perSecond,
              expiresAt,
            },
            session
          );

          const resDoc = await resultRepo.upsertResult(
            {
              raceId: raceObjId,
              userId: p.userId,
              username: p.username,
              isGuest: p.isGuest,
              textId: textDoc._id,
              mode: room.mode,
              netWpm: p.score.netWpm,
              grossWpm: p.score.grossWpm,
              acc: p.score.accuracy,
              timeMs: p.score.finishT,
              dnf: p.score.dnf,
              flagged: p.anticheat.flagged,
              vsGhost,
              excludedReason: p.anticheat.flagged ? 'FLAGGED' : null,
              achievedDayIST: dayIST,
            },
            session
          );

          logger.info(
            {
              event: 'race_result',
              raceId,
              userId: p.userId,
              netWpm: Math.round(p.score.netWpm),
              acc: Math.round(p.score.accuracy * 10) / 10,
              dnf: p.score.dnf,
              flagged: p.anticheat.flagged,
            },
            'Race result persisted'
          );

          if (p.anticheat.flagged) {
            await flagRepo.upsertOpen(
              {
                raceId: raceObjId,
                userId: p.userId,
                username: p.username,
                reasons: p.anticheat.reasons,
                scores: p.anticheat.scores,
                configSnapshot: {
                  speedCeiling: CONSTANTS.SPEED_CEILING_WPM,
                  lowVarianceStd: CONSTANTS.LOW_VARIANCE_STD_MS,
                  flagThreshold: CONSTANTS.FLAG_THRESHOLD_SCORE,
                },
                status: 'OPEN',
              },
              session
            );
            logger.warn(
              {
                event: 'flag_created',
                raceId,
                userId: p.userId,
                reasons: p.anticheat.reasons,
                score: p.anticheat.score,
              },
              'Anti-cheat flag created'
            );
          }

          if (p.isGuest) {
            if (!p.score.dnf && !p.anticheat.flagged && authService) {
              const claimToken = await authService.createClaimToken({
                raceId: raceObjId,
                guestId: p.userId,
                guestName: p.username,
                resultId: resDoc._id,
              });
              extraPerUser[p.userId] = { claimToken, isPersonalBest: false };
            }
            continue;
          }

          // Registered RACER stats/PB/topRun updates (skipped when flagged)
          let isPersonalBest = false;
          if (!p.anticheat.flagged && !p.score.dnf) {
            const existingPb = await pbRepo.findByUserAndText(p.userId, textDoc._id);
            if (!existingPb || p.score.netWpm > existingPb.netWpm) {
              isPersonalBest = true;
              if (existingPb?.raceId) {
                await keystrokeRepo.setRetention(existingPb.raceId, p.userId, defaultExpires, session);
              }
              await keystrokeRepo.setRetention(raceObjId, p.userId, null, session);
              await pbRepo.upsertBest(
                {
                  userId: p.userId,
                  textId: textDoc._id,
                  mode: room.mode,
                  netWpm: p.score.netWpm,
                  raceId: raceObjId,
                  keystrokeId: ksDoc._id,
                },
                session
              );
            }

            if (!textDoc.topRun || p.score.netWpm > textDoc.topRun.netWpm) {
              await keystrokeRepo.setRetention(raceObjId, p.userId, null, session);
              await textRepo.updateTopRun(textDoc._id, {
                userId: new mongoose.Types.ObjectId(p.userId),
                username: p.username,
                netWpm: p.score.netWpm,
                raceId: raceObjId,
                keystrokeId: ksDoc._id,
              });
              textDoc.topRun = { netWpm: p.score.netWpm, keystrokeId: ksDoc._id };
            }

            await keyStatRepo.bulkIncrement(p.userId, p.breakdown.keyStats, session);
            const stats = await resultRepo.computeUserAggregateStats(p.userId);
            await userRepo.updateStats(p.userId, stats);
          }

          extraPerUser[p.userId] = { isPersonalBest };
        }
      });

      onLeaderboardInvalidate?.();
      return extraPerUser;
    },

    async attachClaimedGuestResult({ userId, raceId, guestId }) {
      const user = await userRepo.findById(userId);
      if (!user) return;
      const raceObjId = new mongoose.Types.ObjectId(raceId);
      await Promise.all([
        raceRepo.attachClaimedUser({
          raceId: raceObjId,
          guestId,
          userId,
          username: user.username,
        }),
        resultRepo.attachClaimedUser({
          raceId: raceObjId,
          guestId,
          userId,
          username: user.username,
        }),
        keystrokeRepo.attachClaimedUser({
          raceId: raceObjId,
          guestId,
          userId,
        }),
      ]);
      const stats = await resultRepo.computeUserAggregateStats(userId);
      await userRepo.updateStats(userId, stats);
      onLeaderboardInvalidate?.();
    },
  };
}
