import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioc } from 'socket.io-client';
import { CONSTANTS } from '../../src/config/constants.js';
import { createBaseApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';
import { replay } from '../../src/domain/typingEngine.js';
import { computeBreakdown } from '../../src/domain/breakdown.js';
import { decodeCompactKeys } from '../../src/repositories/keystrokeRepo.js';
import { simulateHuman } from '../../scripts/simulateHuman.js';

function connectClient(url, token) {
  return new Promise((resolve, reject) => {
    const client = ioc(url, { auth: { token }, transports: ['websocket'] });
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

describe('P6 End-to-End Race Pipeline, D1/D21 Secrecy, Reordering, Guest Claim & Bot Flag', () => {
  let mongod;
  let server;
  let container;
  let app;
  let baseUrl;
  const orig = {
    COUNTDOWN_MS: CONSTANTS.COUNTDOWN_MS,
    PRACTICE_COUNTDOWN_MS: CONSTANTS.PRACTICE_COUNTDOWN_MS,
    TEXT_LEAD_MS: CONSTANTS.TEXT_LEAD_MS,
    FINAL_SEQ_WAIT_MS: CONSTANTS.FINAL_SEQ_WAIT_MS,
    RESULTS_WINDOW_MS: CONSTANTS.RESULTS_WINDOW_MS,
  };

  beforeAll(async () => {
    CONSTANTS.COUNTDOWN_MS = 450;
    CONSTANTS.PRACTICE_COUNTDOWN_MS = 350;
    CONSTANTS.TEXT_LEAD_MS = 150;
    CONSTANTS.FINAL_SEQ_WAIT_MS = 100;
    CONSTANTS.RESULTS_WINDOW_MS = 300;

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
    Object.assign(CONSTANTS, orig);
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

  it('runs a full 2-racer + spectator race, verifies D1/D21, seq reorder, breakdown match & guest claim', async () => {
    const sampleBody =
      'Smooth throttle out of turn one lets the car accelerate cleanly down the straightaway lap.';
    await container.services.textService.adminCreate({
      userId: new mongoose.Types.ObjectId(),
      mode: 'QUOTES',
      title: 'Chicane Exit',
      body: sampleBody,
      status: 'ACTIVE',
    });

    const reg1 = await request(app).post('/api/v1/auth/register').send({
      username: 'RacerOne',
      email: 'r1@example.com',
      password: 'Password123',
    });
    const guestRes = await request(app).post('/api/v1/auth/guest').send({ nickname: 'GuestTwo' });
    const specRes = await request(app).post('/api/v1/auth/register').send({
      username: 'Spectator01',
      email: 'spec@example.com',
      password: 'Password123',
    });

    const tok1 = reg1.body.data.accessToken;
    const tokGuest = guestRes.body.data.accessToken;
    const tokSpec = specRes.body.data.accessToken;

    const roomRes = await request(app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${tok1}`)
      .send({ mode: 'QUOTES', maxPlayers: 4 });
    const code = roomRes.body.data.code;

    const s1 = await connectClient(baseUrl, tok1);
    const sGuest = await connectClient(baseUrl, tokGuest);
    const sSpec = await connectClient(baseUrl, tokSpec);

    const specEvents = [];
    sSpec.onAny((ev, payload) => specEvents.push({ ev, payload }));

    await emitAck(s1, 'room:join', { code });
    await emitAck(sGuest, 'room:join', { code });

    const r1Countdown = new Promise((res) => s1.once('race:countdown', res));
    const r1Start = new Promise((res) => s1.once('race:start', res));
    const guestStart = new Promise((res) => sGuest.once('race:start', res));
    const specTrack = new Promise((res) => sSpec.once('race:track', res));

    await emitAck(s1, 'host:start', { code });
    await r1Countdown;

    // Spectator joins DURING COUNTDOWN -> must receive race:track without text
    await emitAck(sSpec, 'room:join', { code });

    const [start1, startGuest, trackSpec] = await Promise.all([r1Start, guestStart, specTrack]);
    expect(start1.text).toBe(sampleBody);
    expect(start1.trackProfile.hash).toBe(trackSpec.trackProfile.hash);
    expect(trackSpec.text).toBeUndefined();
    expect(JSON.stringify(specEvents)).not.toContain(sampleBody);

    // Wait until GO
    const waitMs = Math.max(0, start1.startAt - Date.now() + 25);
    await new Promise((r) => setTimeout(r, waitMs));

    const r1ResultP = new Promise((res) => s1.once('race:result', res));
    const guestResultP = new Promise((res) => sGuest.once('race:result', res));
    const finalP = new Promise((res) => s1.once('race:final', res));

    // Generate valid human keys at ~150 WPM and ~130 WPM (~6.8s real time, well below SPEED_CEILING)
    const keys1 = simulateHuman({ text: sampleBody, targetWpm: 155, errorRate: 0.02, seed: 7 });
    const keysGuest = simulateHuman({ text: sampleBody, targetWpm: 135, errorRate: 0.02, seed: 9 });
    const maxKeyT = Math.max(keys1[keys1.length - 1].t, keysGuest[keysGuest.length - 1].t);

    // Wait until maxKeyT has elapsed so D3 arrivalRel matches human pace with zero clamping
    await new Promise((r) => setTimeout(r, maxKeyT + 100));

    // Send Racer 1 batches in <= 60-key chunks OUT OF ORDER (seq 1 before seq 0)
    const chunks1 = [];
    for (let i = 0; i < keys1.length; i += 45) {
      chunks1.push(keys1.slice(i, i + 45));
    }
    if (chunks1.length > 1) {
      await emitAck(s1, 'race:keys', { raceId: start1.raceId, seq: 1, keys: chunks1[1] });
      await emitAck(s1, 'race:keys', { raceId: start1.raceId, seq: 0, keys: chunks1[0] });
      for (let idx = 2; idx < chunks1.length; idx += 1) {
        await emitAck(s1, 'race:keys', { raceId: start1.raceId, seq: idx, keys: chunks1[idx] });
      }
    } else {
      await emitAck(s1, 'race:keys', { raceId: start1.raceId, seq: 0, keys: chunks1[0] });
    }

    // Send Guest batches
    for (let i = 0, seq = 0; i < keysGuest.length; i += 50, seq += 1) {
      await emitAck(sGuest, 'race:keys', {
        raceId: startGuest.raceId,
        seq,
        keys: keysGuest.slice(i, i + 50),
      });
    }

    const [res1, resGuest, finalEv] = await Promise.all([r1ResultP, guestResultP, finalP]);
    expect(finalEv.results.length).toBe(2);
    expect(res1.flagged).toBe(false);
    expect(resGuest.flagged).toBe(false);
    expect(res1.breakdown.totalKeystrokes).toBeGreaterThan(0);

    // Verify breakdown equals offline replay of stored keystrokes (D22)
    const ksDoc = await container.repos.keystrokeRepo.findByRaceAndUser(
      start1.raceId,
      reg1.body.data.user.id
    );
    expect(ksDoc).toBeTruthy();
    const storedKeys = decodeCompactKeys(ksDoc.keys);
    const offlineState = replay(sampleBody, storedKeys, { mode: 'QUOTES', stopOnError: true });
    const offlineBd = computeBreakdown(sampleBody, offlineState.acceptedKeys, offlineState);
    expect(res1.breakdown.grossWpm).toBe(offlineBd.grossWpm);
    expect(res1.breakdown.correctKeystrokes).toBe(offlineBd.correctKeystrokes);
    expect(res1.breakdown.correctKeystrokes).toBe(sampleBody.length);

    // Guest receives claimToken and claims lap onto new RACER account (D14)
    expect(resGuest.claimToken).toBeTruthy();
    const regClaimer = await request(app).post('/api/v1/auth/register').send({
      username: 'ClaimedUser',
      email: 'claim@example.com',
      password: 'Password123',
    });
    const claimRes = await request(app)
      .post('/api/v1/auth/claim')
      .set('Authorization', `Bearer ${regClaimer.body.data.accessToken}`)
      .send({ claimToken: resGuest.claimToken });
    expect(claimRes.status).toBe(200);
    expect(claimRes.body.data.claimed).toBe(true);

    s1.disconnect();
    sGuest.disconnect();
    sSpec.disconnect();
  });

  it('flags 400 WPM bot via practice:start and creates OPEN Flag in MongoDB', async () => {
    const sampleBody =
      'Telemetry checks every interval to verify that human fingers cannot sustain robotic thirty millisecond key spacing.';
    const textDoc = await container.services.textService.adminCreate({
      userId: new mongoose.Types.ObjectId(),
      mode: 'QUOTES',
      title: 'AntiCheat',
      body: sampleBody,
      status: 'ACTIVE',
    });

    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'BotCheater',
      email: 'bot@example.com',
      password: 'Password123',
    });
    const sock = await connectClient(baseUrl, reg.body.data.accessToken);

    const startP = new Promise((res) => sock.once('race:start', res));
    const ack = await emitAck(sock, 'practice:start', {
      textId: textDoc.id,
      ghost: 'none',
      stopOnError: true,
    });
    expect(ack.ok).toBe(true);

    const started = await startP;
    await new Promise((r) => setTimeout(r, Math.max(0, started.startAt - Date.now() + 20)));

    const resultP = new Promise((res) => sock.once('race:result', res));
    // 400 WPM flat 30ms bot: wait ~2.9s so arrivalRel accommodates 114 * 30ms without D3 clamping
    const botKeys = sampleBody.split('').map((k, i) => ({ k, t: 150 + i * 30 }));
    await new Promise((r) => setTimeout(r, 3100));
    for (let i = 0, seq = 0; i < botKeys.length; i += 60, seq += 1) {
      await emitAck(sock, 'race:keys', {
        raceId: started.raceId,
        seq,
        keys: botKeys.slice(i, i + 60),
      });
    }

    const botResult = await resultP;
    expect(botResult.flagged).toBe(true);
    expect(botResult.reasons).toContain('SPEED_CEILING');
    expect(botResult.reasons).toContain('LOW_VARIANCE');

    const { items: flags } = await container.repos.flagRepo.list({ status: 'OPEN', skip: 0, limit: 10 });
    expect(flags).toHaveLength(1);

    sock.disconnect();
  });
});
