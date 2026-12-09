import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createBaseApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';
import { ResultModel } from '../../src/models/Result.js';
import { RaceModel } from '../../src/models/Race.js';
import { KeystrokeModel } from '../../src/models/Keystroke.js';
import { KeyStatModel } from '../../src/models/KeyStat.js';

describe('P7 Read APIs: Race Breakdown Privacy, Replay, Leaderboard D10 & Weak Keys', () => {
  let mongod;
  let app;
  let container;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    container = createContainer();
    app = createBaseApp({ mountRoutes: container.mountRoutes });
  }, 120_000);

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    container.services.leaderboardService.invalidate();
    await Promise.all(
      Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))
    );
  });

  it('enforces owner/admin privacy on breakdown & replay and returns trackProfile', async () => {
    const u1 = await request(app).post('/api/v1/auth/register').send({
      username: 'OwnerRacer',
      email: 'owner@example.com',
      password: 'Password123',
    });
    const u2 = await request(app).post('/api/v1/auth/register').send({
      username: 'StrangerRacer',
      email: 'stranger@example.com',
      password: 'Password123',
    });

    const textDoc = await container.services.textService.adminCreate({
      userId: new mongoose.Types.ObjectId(),
      mode: 'QUOTES',
      title: 'Replay Text',
      body: 'Every braking zone and exit apex counts on a fast qualifying lap in clean air around the circuit.',
      status: 'ACTIVE',
    });

    const raceId = new mongoose.Types.ObjectId();
    const uid1 = u1.body.data.user.id;
    await RaceModel.create({
      _id: raceId,
      code: 'ABC234',
      type: 'PUBLIC',
      textId: textDoc.id,
      mode: 'QUOTES',
      startAt: new Date(Date.now() - 20_000),
      endedAt: new Date(),
      trackProfileHash: 'hash1234',
      trackProfile: { version: 1, hash: 'hash1234', totalChars: 97, segments: [] },
      participants: [
        {
          userId: uid1,
          username: 'OwnerRacer',
          place: 1,
          netWpm: 92,
          grossWpm: 94.5,
          acc: 97.4,
          timeMs: 12500,
          flagged: true,
          reasons: ['SPEED_CEILING'],
          breakdown: { grossWpm: 94.5, netWpm: 92, typedChars: 97, totalKeystrokes: 100 },
        },
      ],
    });
    await KeystrokeModel.create({
      raceId,
      userId: uid1,
      keys: [[69, 200], [118, 320]],
      checksum: 'chk',
      perSecond: [90],
      expiresAt: null,
    });

    // Stranger gets public result WITHOUT breakdown or reasons
    const pub = await request(app)
      .get(`/api/v1/races/${raceId}`)
      .set('Authorization', `Bearer ${u2.body.data.accessToken}`);
    expect(pub.status).toBe(200);
    expect(pub.body.data.results[0].flagged).toBe(true);
    expect(pub.body.data.results[0].breakdown).toBeUndefined();
    expect(pub.body.data.results[0].reasons).toBeUndefined();

    // Owner sees breakdown and reasons
    const own = await request(app)
      .get(`/api/v1/races/${raceId}`)
      .set('Authorization', `Bearer ${u1.body.data.accessToken}`);
    expect(own.body.data.results[0].breakdown.grossWpm).toBe(94.5);
    expect(own.body.data.results[0].reasons).toEqual(['SPEED_CEILING']);

    // Stranger blocked from replay; owner receives trackProfile + result
    const repBad = await request(app)
      .get(`/api/v1/races/${raceId}/replay/${uid1}`)
      .set('Authorization', `Bearer ${u2.body.data.accessToken}`);
    expect(repBad.status).toBe(403);

    const repOk = await request(app)
      .get(`/api/v1/races/${raceId}/replay/${uid1}`)
      .set('Authorization', `Bearer ${u1.body.data.accessToken}`);
    expect(repOk.status).toBe(200);
    expect(repOk.body.data.trackProfile.hash).toBe('hash1234');
    expect(repOk.body.data.keys).toHaveLength(2);
    expect(repOk.body.data.result.netWpm).toBe(92);
  });

  it('enforces D10 leaderboard rules (>= 10 clean races, excludes flagged/vsGhost) and weak-keys threshold', async () => {
    const rEligible = await request(app).post('/api/v1/auth/register').send({
      username: 'ProTen',
      email: 'pro@example.com',
      password: 'Password123',
    });
    const rUnder10 = await request(app).post('/api/v1/auth/register').send({
      username: 'RookieNine',
      email: 'rookie@example.com',
      password: 'Password123',
    });

    const textId = new mongoose.Types.ObjectId();
    const uidPro = rEligible.body.data.user.id;
    const uidRookie = rUnder10.body.data.user.id;

    // 10 clean races for ProTen (best = 105 WPM) + 1 flagged 250 WPM race
    for (let i = 0; i < 10; i += 1) {
      await ResultModel.create({
        raceId: new mongoose.Types.ObjectId(),
        userId: uidPro,
        username: 'ProTen',
        textId,
        mode: 'QUOTES',
        netWpm: 95 + i + 0.6,
        grossWpm: 97 + i,
        acc: 98,
        timeMs: 20_000,
        achievedDayIST: '2026-12-09',
      });
    }
    await ResultModel.create({
      raceId: new mongoose.Types.ObjectId(),
      userId: uidPro,
      username: 'ProTen',
      textId,
      mode: 'QUOTES',
      netWpm: 250,
      grossWpm: 250,
      acc: 100,
      timeMs: 5_000,
      flagged: true,
      excludedReason: 'FLAGGED',
      achievedDayIST: '2026-12-09',
    });

    // Only 9 clean races for RookieNine (must NOT qualify)
    for (let i = 0; i < 9; i += 1) {
      await ResultModel.create({
        raceId: new mongoose.Types.ObjectId(),
        userId: uidRookie,
        username: 'RookieNine',
        textId,
        mode: 'QUOTES',
        netWpm: 140,
        grossWpm: 142,
        acc: 99,
        timeMs: 14_000,
        achievedDayIST: '2026-12-09',
      });
    }

    const lb = await request(app).get('/api/v1/leaderboard?period=daily&mode=QUOTES');
    expect(lb.status).toBe(200);
    expect(lb.body.data.items).toHaveLength(1);
    expect(lb.body.data.items[0].username).toBe('ProTen');
    expect(lb.body.data.items[0].netWpm).toBe(105);

    const mePro = await request(app)
      .get('/api/v1/leaderboard/me?period=all-time&mode=QUOTES')
      .set('Authorization', `Bearer ${rEligible.body.data.accessToken}`);
    expect(mePro.status).toBe(200);
    expect(mePro.body.data.me.rank).toBe(1);

    const home = await request(app).get('/api/v1/home/summary?mode=QUOTES');
    expect(home.status).toBe(200);
    expect(home.body.data.todayTop5).toHaveLength(1);

    // Weak keys hides keys below 15 presses
    await KeyStatModel.create([
      { userId: uidPro, key: 'a', presses: 40, errors: 4 },
      { userId: uidPro, key: 'z', presses: 4, errors: 2 },
    ]);
    const wk = await request(app)
      .get('/api/v1/users/me/weak-keys')
      .set('Authorization', `Bearer ${rEligible.body.data.accessToken}`);
    expect(wk.status).toBe(200);
    expect(wk.body.data.keyStats.a).toBeTruthy();
    expect(wk.body.data.keyStats.z).toBeUndefined();
  });
});
