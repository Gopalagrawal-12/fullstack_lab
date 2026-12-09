import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { CONSTANTS } from '../src/config/constants.js';
import { connectMongo } from '../src/app.js';
import { createContainer } from '../src/container.js';
import { validateAndNormalizeText } from '../src/domain/textRules.js';
import { replay } from '../src/domain/typingEngine.js';
import { scoreEngineResult } from '../src/domain/scoring.js';
import { computeBreakdown } from '../src/domain/breakdown.js';
import { buildTrackProfile } from '../src/domain/trackProfile.js';
import { analyse } from '../src/domain/anticheat/analyse.js';
import { getDayKeyIST } from '../src/domain/timeWindows.js';
import { UserModel } from '../src/models/User.js';
import { TextModel } from '../src/models/Text.js';
import { RaceModel } from '../src/models/Race.js';
import { ResultModel } from '../src/models/Result.js';
import { KeystrokeModel } from '../src/models/Keystroke.js';
import { PersonalBestModel } from '../src/models/PersonalBest.js';
import { KeyStatModel } from '../src/models/KeyStat.js';
import { FlagModel } from '../src/models/Flag.js';
import { encodeCompactKeys } from '../src/repositories/keystrokeRepo.js';
import { SEED_TEXTS } from './seedTexts.js';
import { simulateHuman } from './simulateHuman.js';

const DEMO_USERS = [
  { username: 'StewardLead', email: 'admin@demo.com', pass: 'Admin@123', role: 'ADMIN', wpm: 0 },
  { username: 'Neha_K', email: 'racer@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 94 },
  { username: 'Aarav_R', email: 'aarav@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 126 },
  { username: 'Vikram_S', email: 'vikram@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 108 },
  { username: 'Meera_T', email: 'meera@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 84 },
  { username: 'Kabir_D', email: 'kabir@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 72 },
  { username: 'Rohan_P', email: 'rohan@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 63 },
  { username: 'Zoya_M', email: 'zoya@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 54 },
  { username: 'Dev_K', email: 'dev@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 44 },
  { username: 'Banned_Bot', email: 'banned@demo.com', pass: 'Racer@123', role: 'RACER', wpm: 115, isBanned: true },
];

export async function seedDatabase(container, { reset = false } = {}) {
  if (reset) {
    await Promise.all([
      UserModel.deleteMany({}),
      TextModel.deleteMany({}),
      RaceModel.deleteMany({}),
      ResultModel.deleteMany({}),
      KeystrokeModel.deleteMany({}),
      PersonalBestModel.deleteMany({}),
      KeyStatModel.deleteMany({}),
      FlagModel.deleteMany({}),
    ]);
  }

  // 1. Seed 10 users idempotently
  const userDocs = [];
  for (const u of DEMO_USERS) {
    let doc = await UserModel.findOne({ email: u.email });
    if (!doc) {
      const passwordHash = await bcrypt.hash(u.pass, env.BCRYPT_ROUNDS);
      doc = await UserModel.create({
        username: u.username,
        usernameLower: u.username.toLowerCase(),
        email: u.email,
        passwordHash,
        role: u.role,
        isBanned: Boolean(u.isBanned),
        bannedReason: u.isBanned ? 'Automated keystroke abuse' : null,
      });
    }
    userDocs.push({ doc, targetWpm: u.wpm });
  }

  // 2. Seed 63 texts idempotently
  const adminUser = userDocs[0].doc;
  const existingTexts = await TextModel.find({});
  const textByHash = new Map(existingTexts.map((t) => [t.bodyHash, t]));
  const textsToInsert = [];
  for (const t of SEED_TEXTS) {
    const clean = validateAndNormalizeText(t.body, t.mode);
    if (!textByHash.has(clean.bodyHash)) {
      textsToInsert.push({
        ...clean,
        title: t.title,
        status: t.status || 'ACTIVE',
        submittedBy: adminUser._id,
      });
    }
  }
  if (textsToInsert.length > 0) {
    await TextModel.insertMany(textsToInsert, { ordered: false });
  }
  const allTexts = await TextModel.find({});
  const activeTexts = allTexts.filter((t) => t.status === 'ACTIVE');

  // 3. Seed 155+ past races if fewer than 150 exist (batched for fast remote Atlas seeding)
  const existingRaceCount = await RaceModel.countDocuments({});
  if (existingRaceCount < 150) {
    const racers = userDocs.filter((u) => u.doc.role === 'RACER' && !u.doc.isBanned);
    const now = Date.now();
    const racesToBuild = 155 - existingRaceCount;

    const raceBatch = [];
    const ksBatch = [];
    const resultBatch = [];
    /** @type {Map<string, any>} */
    const pbBestMap = new Map();
    /** @type {Map<string, any>} */
    const topRunMap = new Map();
    /** @type {Map<string, { presses: number, errors: number }>} */
    const keyStatAgg = new Map();

    const recordCleanStats = (userId, username, textDoc, raceId, ksId, score, breakdown) => {
      const pbKey = `${userId}:${String(textDoc._id)}`;
      const prevPb = pbBestMap.get(pbKey);
      if (!prevPb || score.netWpm > prevPb.netWpm) {
        pbBestMap.set(pbKey, {
          userId,
          textId: textDoc._id,
          mode: textDoc.mode,
          netWpm: score.netWpm,
          raceId,
          keystrokeId: ksId,
        });
      }
      const tid = String(textDoc._id);
      const prevTop = topRunMap.get(tid);
      if (!prevTop || score.netWpm > prevTop.netWpm) {
        topRunMap.set(tid, {
          userId: new mongoose.Types.ObjectId(userId),
          username,
          netWpm: score.netWpm,
          raceId,
          keystrokeId: ksId,
        });
      }
      for (const [k, stat] of Object.entries(breakdown.keyStats || {})) {
        const ksKey = `${userId}::${k}`;
        const cur = keyStatAgg.get(ksKey) || { userId, key: k, presses: 0, errors: 0 };
        cur.presses += stat.presses || 0;
        cur.errors += stat.errors || 0;
        keyStatAgg.set(ksKey, cur);
      }
    };

    for (let i = 0; i < racesToBuild; i += 1) {
      // Ensure top racers get >= 12 clean races in QUOTES & CODE (including today IST) for rich boards/telemetry
      const racerEntry = racers[i < 48 ? i % 3 : i % racers.length];
      const textDoc =
        i < 42
          ? activeTexts.filter((t) => t.mode === (i % 3 === 0 ? 'CODE' : 'QUOTES'))[i % 10] ||
            activeTexts[i % activeTexts.length]
          : activeTexts[i % activeTexts.length];
      const daysAgo = i < 24 ? 0 : Math.floor(((i - 24) / Math.max(1, racesToBuild - 24)) * 35);
      const startAt = now - daysAgo * 86_400_000 - (i % 7) * 600_000 - 120_000;

      const keys = simulateHuman({
        text: textDoc.body,
        mode: textDoc.mode,
        targetWpm: racerEntry.targetWpm + ((i % 9) - 4),
        errorRate: 0.025,
        seed: 1000 + i * 17,
      });

      const engineRes = replay(textDoc.body, keys, { mode: textDoc.mode, stopOnError: true });
      const score = scoreEngineResult(engineRes);
      const breakdown = computeBreakdown(textDoc.body, engineRes.acceptedKeys, engineRes);
      const ac = analyse(keys, score);
      const trackProfile = buildTrackProfile(textDoc.body, textDoc.mode, CONSTANTS);

      const raceId = new mongoose.Types.ObjectId();
      const ksId = new mongoose.Types.ObjectId();
      const endedAt = startAt + score.finishT;

      raceBatch.push({
        _id: raceId,
        code: `SD${String(i).padStart(4, '0')}`,
        type: 'PUBLIC',
        textId: textDoc._id,
        mode: textDoc.mode,
        startAt: new Date(startAt),
        endedAt: new Date(endedAt),
        vsGhost: false,
        trackProfileHash: trackProfile.hash,
        trackProfile,
        participants: [
          {
            userId: String(racerEntry.doc._id),
            username: racerEntry.doc.username,
            place: 1,
            netWpm: score.netWpm,
            grossWpm: score.grossWpm,
            acc: score.accuracy,
            timeMs: score.finishT,
            dnf: false,
            flagged: ac.flagged,
            reasons: ac.reasons,
            breakdown,
          },
        ],
      });

      ksBatch.push({
        _id: ksId,
        raceId,
        userId: String(racerEntry.doc._id),
        keys: encodeCompactKeys(keys),
        checksum: `seed_${i}`,
        perSecond: breakdown.perSecond,
        expiresAt: new Date(now + 30 * 86_400_000),
      });

      resultBatch.push({
        raceId,
        userId: String(racerEntry.doc._id),
        username: racerEntry.doc.username,
        textId: textDoc._id,
        mode: textDoc.mode,
        netWpm: score.netWpm,
        grossWpm: score.grossWpm,
        acc: score.accuracy,
        timeMs: score.finishT,
        dnf: false,
        flagged: ac.flagged,
        vsGhost: false,
        achievedDayIST: getDayKeyIST(endedAt),
        createdAt: new Date(endedAt),
      });

      if (!ac.flagged) {
        recordCleanStats(
          String(racerEntry.doc._id),
          racerEntry.doc.username,
          textDoc,
          raceId,
          ksId,
          score,
          breakdown
        );
      }
    }

    // Seed 2 multi-racer head-to-head showcase races (so PhotoFinish gap strips have 4 drivers)
    const showcaseRacers = racers.slice(0, 4);
    for (let sIdx = 0; sIdx < 2 && showcaseRacers.length >= 2; sIdx += 1) {
      const textDoc = activeTexts[sIdx];
      const raceId = new mongoose.Types.ObjectId();
      const startAt = now - (sIdx + 1) * 1_800_000;
      const trackProfile = buildTrackProfile(textDoc.body, textDoc.mode, CONSTANTS);
      const participants = [];
      let maxFinish = 0;

      for (let pIdx = 0; pIdx < showcaseRacers.length; pIdx += 1) {
        const entry = showcaseRacers[pIdx];
        const keys = simulateHuman({
          text: textDoc.body,
          mode: textDoc.mode,
          targetWpm: entry.targetWpm,
          errorRate: 0.02,
          seed: 9000 + sIdx * 20 + pIdx,
        });
        const eng = replay(textDoc.body, keys, { mode: textDoc.mode, stopOnError: true });
        const sc = scoreEngineResult(eng);
        const bd = computeBreakdown(textDoc.body, eng.acceptedKeys, eng);
        maxFinish = Math.max(maxFinish, sc.finishT);
        participants.push({ entry, keys, sc, bd });
      }
      participants.sort((a, b) => a.sc.finishT - b.sc.finishT);
      const endedAt = startAt + maxFinish;

      raceBatch.push({
        _id: raceId,
        code: `SHOW0${sIdx + 1}`,
        type: 'PUBLIC',
        textId: textDoc._id,
        mode: textDoc.mode,
        startAt: new Date(startAt),
        endedAt: new Date(endedAt),
        vsGhost: false,
        trackProfileHash: trackProfile.hash,
        trackProfile,
        participants: participants.map((p, idx) => ({
          userId: String(p.entry.doc._id),
          username: p.entry.doc.username,
          place: idx + 1,
          netWpm: p.sc.netWpm,
          grossWpm: p.sc.grossWpm,
          acc: p.sc.accuracy,
          timeMs: p.sc.finishT,
          dnf: false,
          flagged: false,
          reasons: [],
          breakdown: p.bd,
        })),
      });

      for (const p of participants) {
        const ksId = new mongoose.Types.ObjectId();
        ksBatch.push({
          _id: ksId,
          raceId,
          userId: String(p.entry.doc._id),
          keys: encodeCompactKeys(p.keys),
          checksum: `show_${sIdx}_${p.entry.doc.username}`,
          perSecond: p.bd.perSecond,
          expiresAt: new Date(now + 30 * 86_400_000),
        });
        resultBatch.push({
          raceId,
          userId: String(p.entry.doc._id),
          username: p.entry.doc.username,
          textId: textDoc._id,
          mode: textDoc.mode,
          netWpm: p.sc.netWpm,
          grossWpm: p.sc.grossWpm,
          acc: p.sc.accuracy,
          timeMs: p.sc.finishT,
          dnf: false,
          flagged: false,
          vsGhost: false,
          achievedDayIST: getDayKeyIST(endedAt),
          createdAt: new Date(endedAt),
        });
        recordCleanStats(
          String(p.entry.doc._id),
          p.entry.doc.username,
          textDoc,
          raceId,
          ksId,
          p.sc,
          p.bd
        );
      }
    }

    await Promise.all([
      RaceModel.insertMany(raceBatch),
      KeystrokeModel.insertMany(ksBatch),
      ResultModel.insertMany(resultBatch),
    ]);

    // Mark PB keystrokes as permanent retention and write PBs, topRuns, keyStats in bulk
    const pbOps = [];
    const pbKsIds = [];
    for (const pb of pbBestMap.values()) {
      pbKsIds.push(pb.keystrokeId);
      pbOps.push({
        updateOne: {
          filter: { userId: pb.userId, textId: pb.textId },
          update: { $set: pb },
          upsert: true,
        },
      });
    }
    const textOps = [];
    for (const [tid, topRun] of topRunMap.entries()) {
      textOps.push({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(tid) },
          update: { $set: { topRun } },
        },
      });
    }
    const keyStatOps = Array.from(keyStatAgg.values()).map((ks) => ({
      updateOne: {
        filter: { userId: ks.userId, key: ks.key },
        update: { $inc: { presses: ks.presses, errors: ks.errors } },
        upsert: true,
      },
    }));

    await Promise.all([
      pbOps.length ? PersonalBestModel.bulkWrite(pbOps) : Promise.resolve(),
      pbKsIds.length
        ? KeystrokeModel.updateMany({ _id: { $in: pbKsIds } }, { $set: { expiresAt: null } })
        : Promise.resolve(),
      textOps.length ? TextModel.bulkWrite(textOps) : Promise.resolve(),
      keyStatOps.length ? KeyStatModel.bulkWrite(keyStatOps) : Promise.resolve(),
    ]);

    // Recompute User.stats for all racers in parallel
    await Promise.all(
      racers.map(async (r) => {
        const stats = await container.repos.resultRepo.computeUserAggregateStats(String(r.doc._id));
        await container.repos.userRepo.updateStats(r.doc._id, stats);
      })
    );
  }

  // 4. Seed 2 OPEN flags (1 bot SPEED_CEILING+LOW_VARIANCE, 1 PASTE)
  const openCount = await FlagModel.countDocuments({ status: 'OPEN' });
  if (openCount < 2) {
    const suspect = userDocs[5].doc; // Kabir_D
    const textA = activeTexts[0];
    const textB = activeTexts[1];

    const botKeys = textA.body.split('').map((k, idx) => ({ k, t: 140 + idx * 30 }));
    const pasteKeys = textB.body.split('').map((k) => ({ k, t: 850 }));
    const cases = [
      { text: textA, keys: botKeys, signals: [], code: 'FLGBOT' },
      { text: textB, keys: pasteKeys, signals: [{ type: 'paste', t: 850 }], code: 'FLGPST' },
    ];

    for (const c of cases) {
      const eng = replay(c.text.body, c.keys, { mode: c.text.mode, stopOnError: true });
      const sc = scoreEngineResult(eng);
      const bd = computeBreakdown(c.text.body, eng.acceptedKeys, eng, c.signals);
      const ac = analyse(c.keys, sc, c.signals);
      const tp = buildTrackProfile(c.text.body, c.text.mode, CONSTANTS);
      const raceId = new mongoose.Types.ObjectId();

      await RaceModel.create({
        _id: raceId,
        code: c.code,
        type: 'PUBLIC',
        textId: c.text._id,
        mode: c.text.mode,
        startAt: new Date(Date.now() - 20_000),
        endedAt: new Date(),
        trackProfileHash: tp.hash,
        trackProfile: tp,
        participants: [
          {
            userId: String(suspect._id),
            username: suspect.username,
            place: 1,
            netWpm: sc.netWpm,
            grossWpm: sc.grossWpm,
            acc: sc.accuracy,
            timeMs: sc.finishT,
            flagged: true,
            reasons: ac.reasons,
            breakdown: bd,
          },
        ],
      });

      await KeystrokeModel.create({
        raceId,
        userId: String(suspect._id),
        keys: encodeCompactKeys(c.keys),
        checksum: c.code,
        perSecond: bd.perSecond,
        expiresAt: null,
      });

      await ResultModel.create({
        raceId,
        userId: String(suspect._id),
        username: suspect.username,
        textId: c.text._id,
        mode: c.text.mode,
        netWpm: sc.netWpm,
        grossWpm: sc.grossWpm,
        acc: sc.accuracy,
        timeMs: sc.finishT,
        flagged: true,
        excludedReason: 'FLAGGED',
        achievedDayIST: getDayKeyIST(Date.now()),
      });

      await FlagModel.create({
        raceId,
        userId: String(suspect._id),
        username: suspect.username,
        reasons: ac.reasons,
        scores: ac.scores,
        status: 'OPEN',
      });
    }
  }

  return {
    users: await UserModel.countDocuments({}),
    texts: await TextModel.countDocuments({}),
    races: await RaceModel.countDocuments({}),
    flags: await FlagModel.countDocuments({ status: 'OPEN' }),
  };
}

async function runCli() {
  const reset = process.argv.includes('--reset');
  await connectMongo(env.MONGO_URI);
  const container = createContainer();
  const summary = await seedDatabase(container, { reset });
  console.log('Seed complete:', summary);
  console.log('Demo credentials:');
  console.log('  ADMIN : admin@demo.com / Admin@123');
  console.log('  RACER : racer@demo.com / Racer@123 (Neha_K)');
  console.log('  RACERS: aarav@demo.com, vikram@demo.com, meera@demo.com / Racer@123');
  console.log('  BANNED: banned@demo.com / Racer@123');
  await mongoose.disconnect();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
