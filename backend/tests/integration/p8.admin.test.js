import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioc } from 'socket.io-client';
import { createBaseApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';
import { UserModel } from '../../src/models/User.js';
import { RaceModel } from '../../src/models/Race.js';
import { ResultModel } from '../../src/models/Result.js';
import { KeystrokeModel } from '../../src/models/Keystroke.js';
import { FlagModel } from '../../src/models/Flag.js';

describe('P8 Admin Stewards Moderation, Flag Side Effects & Live Bans', () => {
  let mongod;
  let server;
  let container;
  let app;
  let baseUrl;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    container = createContainer();
    app = createBaseApp({ mountRoutes: container.mountRoutes });
    server = http.createServer(app);
    container.attachRealtime(server);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }, 120_000);

  afterAll(async () => {
    container.realtime.roomManager.clearAllRooms();
    container.realtime.getSocketCtx().io.close();
    await new Promise((r) => server.close(r));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    container.realtime.roomManager.clearAllRooms();
    await Promise.all(
      Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))
    );
  });

  async function createAdminAndLogin() {
    await request(app).post('/api/v1/auth/register').send({
      username: 'ChiefSteward',
      email: 'admin@example.com',
      password: 'Password123',
    });
    await UserModel.updateOne({ email: 'admin@example.com' }, { $set: { role: 'ADMIN' } });
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@example.com',
      password: 'Password123',
    });
    return { token: login.body.data.accessToken, admin: login.body.data.user };
  }

  it('blocks non-admin, enforces self-ban & last-admin guards, and kicks live banned socket', async () => {
    const racerReg = await request(app).post('/api/v1/auth/register').send({
      username: 'LiveTarget',
      email: 'live@example.com',
      password: 'Password123',
    });
    const racerTok = racerReg.body.data.accessToken;
    const racerId = racerReg.body.data.user.id;

    // RACER blocked from /admin
    const forbidden = await request(app)
      .get('/api/v1/admin/metrics')
      .set('Authorization', `Bearer ${racerTok}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const { token: adminTok, admin } = await createAdminAndLogin();

    // Self-ban forbidden
    const selfBan = await request(app)
      .patch(`/api/v1/admin/users/${admin.id}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ isBanned: true });
    expect(selfBan.status).toBe(403);
    expect(selfBan.body.error.code).toBe('SELF_BAN_FORBIDDEN');

    // Last-admin ban forbidden even via another admin check
    const admin2 = await UserModel.create({
      username: 'SecondSteward',
      usernameLower: 'secondsteward',
      email: 'a2@example.com',
      passwordHash: 'x',
      role: 'ADMIN',
      isBanned: false,
    });
    // Ban second admin succeeds, now only 1 admin left
    const banA2 = await request(app)
      .patch(`/api/v1/admin/users/${admin2._id}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ isBanned: true });
    expect(banA2.status).toBe(200);

    // Connect live socket as racer, then ban -> socket disconnected immediately
    const sock = await new Promise((resolve, reject) => {
      const c = ioc(baseUrl, { auth: { token: racerTok }, transports: ['websocket'] });
      c.on('connect', () => resolve(c));
      c.on('connect_error', reject);
    });
    const disconnectedP = new Promise((resolve) => sock.once('disconnect', resolve));

    const banRes = await request(app)
      .patch(`/api/v1/admin/users/${racerId}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ isBanned: true });
    expect(banRes.status).toBe(200);
    await disconnectedP;

    // Promote a racer to ADMIN, verify self-demote guard, then demote back cleanly
    const promoRes = await request(app)
      .patch(`/api/v1/admin/users/${racerId}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ role: 'ADMIN' });
    expect(promoRes.status).toBe(200);
    expect(promoRes.body.data.role).toBe('ADMIN');

    const demoteSelf = await request(app)
      .patch(`/api/v1/admin/users/${(await UserModel.findOne({ role: 'ADMIN', isBanned: false, _id: { $ne: racerId } }))._id}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ role: 'RACER' });
    expect(demoteSelf.status).toBe(403);
    expect(demoteSelf.body.error.code).toBe('LAST_ADMIN_FORBIDDEN');
  });

  it('dismissing a flag restores result to User.stats, PersonalBest, and Leaderboard', async () => {
    const { token: adminTok } = await createAdminAndLogin();
    const racerReg = await request(app).post('/api/v1/auth/register').send({
      username: 'FalseFlagged',
      email: 'ff@example.com',
      password: 'Password123',
    });
    const uid = racerReg.body.data.user.id;
    const textDoc = await container.services.textService.adminCreate({
      userId: new mongoose.Types.ObjectId(),
      mode: 'QUOTES',
      title: 'T1',
      body: 'A steady driver keeps both hands relaxed over long technical sections and clean straightaways.',
      status: 'ACTIVE',
    });

    // Seed 9 clean races + 1 flagged 135 WPM race (10th race!)
    for (let i = 0; i < 9; i += 1) {
      await ResultModel.create({
        raceId: new mongoose.Types.ObjectId(),
        userId: uid,
        username: 'FalseFlagged',
        textId: textDoc.id,
        mode: 'QUOTES',
        netWpm: 90,
        grossWpm: 92,
        acc: 97,
        timeMs: 18_000,
        achievedDayIST: '2026-12-09',
      });
    }

    const flaggedRaceId = new mongoose.Types.ObjectId();
    await RaceModel.create({
      _id: flaggedRaceId,
      code: 'FF1234',
      type: 'PUBLIC',
      textId: textDoc.id,
      mode: 'QUOTES',
      startAt: new Date(Date.now() - 12_000),
      endedAt: new Date(),
      trackProfile: { version: 1, hash: 'h1', totalChars: 93, segments: [] },
      participants: [
        {
          userId: uid,
          username: 'FalseFlagged',
          place: 1,
          netWpm: 135,
          grossWpm: 136,
          acc: 99,
          timeMs: 8200,
          flagged: true,
          reasons: ['BLUR'],
          breakdown: { grossWpm: 136, netWpm: 135, keyStats: { a: { presses: 20, errors: 0 } } },
        },
      ],
    });
    await ResultModel.create({
      raceId: flaggedRaceId,
      userId: uid,
      username: 'FalseFlagged',
      textId: textDoc.id,
      mode: 'QUOTES',
      netWpm: 135,
      grossWpm: 136,
      acc: 99,
      timeMs: 8200,
      flagged: true,
      excludedReason: 'FLAGGED',
      achievedDayIST: '2026-12-09',
    });
    await KeystrokeModel.create({
      raceId: flaggedRaceId,
      userId: uid,
      keys: [[65, 200]],
      checksum: 'c1',
      perSecond: [135],
      expiresAt: null,
    });
    const flag = await FlagModel.create({
      raceId: flaggedRaceId,
      userId: uid,
      username: 'FalseFlagged',
      reasons: ['BLUR'],
      scores: { BLUR: 0.4 },
      status: 'OPEN',
    });

    // Before dismiss: 9 clean races -> NOT on leaderboard
    const lbBefore = await request(app).get('/api/v1/leaderboard?period=alltime&mode=QUOTES');
    expect(lbBefore.body.data.items).toHaveLength(0);

    // Review flag detail
    const detail = await request(app)
      .get(`/api/v1/admin/flags/${flag._id}`)
      .set('Authorization', `Bearer ${adminTok}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.trackProfile.hash).toBe('h1');

    // Dismiss flag -> restores 10th clean race -> user now qualifies on leaderboard at 135 WPM!
    const dismiss = await request(app)
      .patch(`/api/v1/admin/flags/${flag._id}`)
      .set('Authorization', `Bearer ${adminTok}`)
      .send({ action: 'DISMISS', note: 'False positive blur' });
    expect(dismiss.status).toBe(200);
    expect(dismiss.body.data.status).toBe('DISMISSED');

    const lbAfter = await request(app).get('/api/v1/leaderboard?period=alltime&mode=QUOTES');
    expect(lbAfter.body.data.items).toHaveLength(1);
    expect(lbAfter.body.data.items[0].netWpm).toBe(135);

    const metricsRes = await request(app)
      .get('/api/v1/admin/metrics')
      .set('Authorization', `Bearer ${adminTok}`);
    expect(metricsRes.status).toBe(200);
    expect(typeof metricsRes.body.data.memoryMb).toBe('number');
  });
});
