import { CONSTANTS } from '../config/constants.js';
import { decodeCompactKeys } from '../repositories/keystrokeRepo.js';
import { simulateHuman } from '../../scripts/simulateHuman.js';

/**
 * Resolve server-driven ghost keystrokes (D2):
 * - 'best' / 'PB': user's PersonalBest keystrokes on this text
 * - 'top' / 'TOP': text's topRun keystrokes
 * - Fallback: synthetic human-like pace bot at CONSTANTS.SYNTHETIC_GHOST_WPM
 */
export function createGhostService({ pbRepo, keystrokeRepo }) {
  return {
    async loadGhostKeys({ userId, textDoc, source = 'TOP' }) {
      const modePref = String(source || 'TOP').toUpperCase();
      let keystrokeId = null;
      let label = 'PACE BOT';

      if ((modePref === 'PB' || modePref === 'BEST') && userId && pbRepo) {
        const pb = await pbRepo.findByUserAndText(userId, textDoc._id);
        if (pb?.keystrokeId) {
          keystrokeId = pb.keystrokeId;
          label = 'YOUR PB';
        }
      }

      if (!keystrokeId && textDoc.topRun?.keystrokeId) {
        keystrokeId = textDoc.topRun.keystrokeId;
        label = textDoc.topRun.username ? `TOP: ${textDoc.topRun.username}` : 'TOP RUN';
      }

      if (keystrokeId && keystrokeRepo) {
        const ks = await keystrokeRepo.findById(keystrokeId);
        if (ks?.keys?.length > 0) {
          return {
            username: label,
            keys: decodeCompactKeys(ks.keys),
          };
        }
      }

      // Synthetic fallback (D2)
      const seed = parseInt(String(textDoc._id).slice(-8), 16) || 42;
      return {
        username: `GHOST ${CONSTANTS.SYNTHETIC_GHOST_WPM}`,
        keys: simulateHuman({
          text: textDoc.body,
          mode: textDoc.mode,
          targetWpm: CONSTANTS.SYNTHETIC_GHOST_WPM,
          errorRate: 0.02,
          seed,
        }),
      };
    },
  };
}
