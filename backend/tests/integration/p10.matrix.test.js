import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioc } from 'socket.io-client';
import { CONSTANTS } from '../../src/config/constants.js';
import { createBaseApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';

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

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for ${event}`));
    }, timeoutMs);
    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(payload);
      }
    }
    socket.on(event, handler);
  });
}

async function computeClockOffset(socket, localNowFn) {
  const samples = [];
  for (let i = 0; i < 5; i += 1) {
    const t0 = localNowFn();
    const pong = await emitAck(socket, 'time:ping', { t0 });
    const t1 = localNowFn();
    const rtt = t1 - t0;
    const offset = pong.data.serverNow - (t0 + rtt / 2);
    samples.push({ rtt, offset });
  }
  const sortedRtts = samples.map((s) => s.rtt).sort((a, b) => a - b);
  const medianRtt = sortedRtts[Math.floor(sortedRtts.length / 2)];
  const valid = samples.filter((s) => s.rtt <= Math.max(10, medianRtt * 2));
  const offsets = (valid.length ? valid : samples).map((s) => s.offset).sort((a, b) => a - b);
  return offsets[Math.floor(offsets.length / 2)];
}

describe('P10 Hardening & Verification Matrix', () => {
  let mongod;
  let server;
  let container;
  let app;
  let baseUrl;

  const orig = {
    PUBLIC_WAIT_MS: CONSTANTS.PUBLIC_WAIT_MS,
    COUNTDOWN_MS: CONSTANTS.COUNTDOWN_MS,
    TEXT_LEAD_MS: CONSTANTS.TEXT_LEAD_MS,
    DISCONNECT_GRACE_MS: CONSTANTS.DISCONNECT_GRACE_MS,
    RACE_END_AFTER_FIRST_MS: CONSTANTS.RACE_END_AFTER_FIRST_MS,
    RACE_HARD_CAP_MS: CONSTANTS.RACE_HARD_CAP_MS,
    FINAL_SEQ_WAIT_MS: CONSTANTS.FINAL_SEQ_WAIT_MS,
    RESULTS_WINDOW_MS: CONSTANTS.RESULTS_WINDOW_MS,
  };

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
    Object.assign(CONSTANTS, orig);
    container.realtime.roomManager.clearAllRooms();
    container.realtime.getSocketCtx().io.close();
    await new Promise((r) => server.close(r));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    Object.assign(CONSTANTS, orig);
    container.realtime.roomManager.clearAllRooms();
    await Promise.all(
      Object.values(mongoose.connection.collections).map((col) => col.deleteMany({}))
    );
    await mongoose.connection.collection('texts').insertOne({
      body: 'Calibration straight through sector one before heavy braking into turn four and clean throttle onto the pit straight.',
      bodyHash: `matrix_hash_${Date.now()}`,
      mode: 'QUOTES',
      source: 'Matrix',
      length: 120,
      difficulty: 'MEDIUM',
      status: 'ACTIVE',
      timesRaced: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  async function registerUser(username, email) {
    const res = await request(app).post('/api/v1/auth/register').send({
      username,
      email,
      password: 'Password123',
    });
    return res.body.data;
  }

  it('synchronizes a +5 min wrong-clock client within 50ms of true-clock startAt', async () => {
    CONSTANTS.COUNTDOWN_MS = 600;
    CONSTANTS.TEXT_LEAD_MS = 150;

    const u1 = await registerUser('clocktrue', 'clock1@test.com');
    const u2 = await registerUser('clockskew', 'clock2@test.com');

    const trueClock = () => Date.now();
    const skewedClock = () => Date.now() + 300_000; // +5 minutes wrong

    const s1 = await connectClient(baseUrl, u1.accessToken);
    const s2 = await connectClient(baseUrl, u2.accessToken);

    const offset1 = await computeClockOffset(s1, trueClock);
    const offset2 = await computeClockOffset(s2, skewedClock);
    expect(Math.abs(offset2 + 300_000)).toBeLessThan(100);

    const roomRes = await request(app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${u1.accessToken}`)
      .send({ mode: 'QUOTES', maxPlayers: 4 });
    const code = roomRes.body.data.code;

    await emitAck(s1, 'room:join', { code });
    await emitAck(s2, 'room:join', { code });

    const cd1P = waitForEvent(s1, 'race:countdown');
    const cd2P = waitForEvent(s2, 'race:countdown');
    await emitAck(s1, 'host:start', {});
    const [cd1, cd2] = await Promise.all([cd1P, cd2P]);

    // Convert server epoch startAt into each client's local clock epoch, then compare true wall delta
    const localStart1 = cd1.startAt - offset1;
    const localStart2TrueWall = cd2.startAt - offset2 - 300_000;
    expect(Math.abs(localStart1 - localStart2TrueWall)).toBeLessThan(50);

    s1.disconnect();
    s2.disconnect();
  });

  it('spawns server-driven ghost opponent (vsGhost) when a solo public racer waits past PUBLIC_WAIT_MS', async () => {
    CONSTANTS.PUBLIC_WAIT_MS = 220;
    CONSTANTS.COUNTDOWN_MS = 300;
    CONSTANTS.TEXT_LEAD_MS = 100;
    CONSTANTS.FINAL_SEQ_WAIT_MS = 60;
    CONSTANTS.RESULTS_WINDOW_MS = 150;

    const u1 = await registerUser('loneracer', 'lone@test.com');
    const s1 = await connectClient(baseUrl, u1.accessToken);

    const startP = waitForEvent(s1, 'race:start');
    const quickRes = await emitAck(s1, 'room:quick', { mode: 'QUOTES' });
    expect(quickRes.ok).toBe(true);

    const startPayload = await startP;
    expect(startPayload.text).toBeTruthy();

    // Verify room:state has server-injected ghost racer
    const room = container.realtime.roomStore.get(quickRes.data.code);
    expect(room.participants.some((p) => p.isGhost)).toBe(true);
    expect(room.race.vsGhost).toBe(true);

    // Wait for GO + complete text
    const waitGo = Math.max(0, startPayload.startAt - Date.now()) + 30;
    await new Promise((r) => setTimeout(r, waitGo));

    const finalP = waitForEvent(s1, 'race:final');
    const keys = startPayload.text.split('').map((k, i) => ({ k, t: 150 + i * 22 }));
    for (let s = 0, idx = 0; idx < keys.length; idx += 45, s += 1) {
      await emitAck(s1, 'race:keys', {
        raceId: startPayload.raceId,
        seq: s,
        keys: keys.slice(idx, idx + 45),
      });
    }

    const fin = await finalP;
    expect(fin.results.some((r) => r.isGhost)).toBe(true);
    expect(fin.results.some((r) => r.userId === u1.user.id && !r.dnf)).toBe(true);

    const raceRes = await request(app).get(`/api/v1/races/${startPayload.raceId}`);
    expect(raceRes.body.data.vsGhost).toBe(true);

    s1.disconnect();
  });

  it('resumes reconnecting racer within grace and marks DNF after grace expires', async () => {
    CONSTANTS.COUNTDOWN_MS = 300;
    CONSTANTS.TEXT_LEAD_MS = 100;
    CONSTANTS.DISCONNECT_GRACE_MS = 15_000;
    CONSTANTS.FINAL_SEQ_WAIT_MS = 60;
    CONSTANTS.RESULTS_WINDOW_MS = 150;

    const u1 = await registerUser('reconn1', 'reconn1@test.com');
    const u2 = await registerUser('reconn2', 'reconn2@test.com');

    let s1 = await connectClient(baseUrl, u1.accessToken);
    const s2 = await connectClient(baseUrl, u2.accessToken);

    const roomRes = await request(app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${u1.accessToken}`)
      .send({ mode: 'QUOTES', maxPlayers: 4 });
    const code = roomRes.body.data.code;

    await emitAck(s1, 'room:join', { code });
    await emitAck(s2, 'room:join', { code });

    const start1P = waitForEvent(s1, 'race:start');
    const start2P = waitForEvent(s2, 'race:start');
    await emitAck(s1, 'host:start', {});
    const [start1] = await Promise.all([start1P, start2P]);

    await new Promise((r) => setTimeout(r, Math.max(0, start1.startAt - Date.now()) + 30));

    // Racer 1 types first 10 chars then drops connection
    const firstChunk = start1.text
      .slice(0, 10)
      .split('')
      .map((k, i) => ({ k, t: 160 + i * 25 }));
    await emitAck(s1, 'race:keys', { raceId: start1.raceId, seq: 0, keys: firstChunk });
    s1.disconnect();

    await new Promise((r) => setTimeout(r, 80));

    // Reconnect within 15s grace
    s1 = await connectClient(baseUrl, u1.accessToken);
    const rejoinStartP = waitForEvent(s1, 'race:start');
    const joinAck = await emitAck(s1, 'room:join', { code });
    expect(joinAck.ok).toBe(true);

    const meState = joinAck.data.participants.find((p) => p.userId === u1.user.id);
    expect(meState.pos).toBe(10);
    expect(meState.lastAcceptedSeq).toBe(0);
    const rejoinedStart = await rejoinStartP;
    expect(rejoinedStart.raceId).toBe(start1.raceId);

    // Finish remaining chars on s1 + full text on s2
    const restKeys = start1.text
      .slice(10)
      .split('')
      .map((k, i) => ({ k, t: 600 + i * 22 }));
    const s2Keys = start1.text.split('').map((k, i) => ({ k, t: 200 + i * 25 }));

    const finalP = waitForEvent(s1, 'race:final');
    for (let seq = 1, i = 0; i < restKeys.length; i += 45, seq += 1) {
      await emitAck(s1, 'race:keys', {
        raceId: start1.raceId,
        seq,
        keys: restKeys.slice(i, i + 45),
      });
    }
    for (let seq = 0, i = 0; i < s2Keys.length; i += 45, seq += 1) {
      await emitAck(s2, 'race:keys', {
        raceId: start1.raceId,
        seq,
        keys: s2Keys.slice(i, i + 45),
      });
    }

    const fin = await finalP;
    expect(fin.results.find((r) => r.userId === u1.user.id).dnf).toBe(false);

    // Wait for results reset -> now test short grace expiry DNF
    await new Promise((r) => setTimeout(r, 200));
    CONSTANTS.DISCONNECT_GRACE_MS = 180;
    const startNextP = waitForEvent(s1, 'race:start');
    await emitAck(s1, 'host:start', {});
    const nextStart = await startNextP;
    await new Promise((r) => setTimeout(r, Math.max(0, nextStart.startAt - Date.now()) + 30));

    s2.disconnect();
    await new Promise((r) => setTimeout(r, 260));

    const fin2P = waitForEvent(s1, 'race:final');
    const allKeys = nextStart.text.split('').map((k, i) => ({ k, t: 350 + i * 20 }));
    for (let seq = 0, i = 0; i < allKeys.length; i += 45, seq += 1) {
      await emitAck(s1, 'race:keys', {
        raceId: nextStart.raceId,
        seq,
        keys: allKeys.slice(i, i + 45),
      });
    }
    const fin2 = await fin2P;
    expect(fin2.results.find((r) => r.userId === u2.user.id).dnf).toBe(true);

    s1.disconnect();
  });

  it('enforces RACE_END_AFTER_FIRST_MS, RACE_HARD_CAP_MS, rate limits, and 400/401/403/404 paths', async () => {
    CONSTANTS.COUNTDOWN_MS = 250;
    CONSTANTS.TEXT_LEAD_MS = 80;
    CONSTANTS.RACE_END_AFTER_FIRST_MS = 220;
    CONSTANTS.FINAL_SEQ_WAIT_MS = 50;
    CONSTANTS.RESULTS_WINDOW_MS = 150;

    // 1. REST negative matrix (400/401/403/404)
    const u1 = await registerUser('cap1', 'cap1@test.com');
    const u2 = await registerUser('cap2', 'cap2@test.com');
    const guest = (await request(app).post('/api/v1/auth/guest').send({ nickname: 'GuestCap' }))
      .body.data;

    expect((await request(app).post('/api/v1/rooms').send({ mode: 'QUOTES' })).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/rooms')
          .set('Authorization', `Bearer ${guest.accessToken}`)
          .send({ mode: 'QUOTES' })
      ).body.error.code
    ).toBe('GUEST_NOT_ALLOWED');
    expect(
      (
        await request(app)
          .get('/api/v1/rooms/NOPE99')
          .set('Authorization', `Bearer ${u1.accessToken}`)
      ).status
    ).toBe(404);
    expect(
      (
        await request(app)
          .post('/api/v1/texts')
          .set('Authorization', `Bearer ${u1.accessToken}`)
          .send({ mode: 'QUOTES', body: 'too short' })
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/v1/admin/metrics')
          .set('Authorization', `Bearer ${u1.accessToken}`)
      ).status
    ).toBe(403);

    // 2. RACE_END_AFTER_FIRST_MS & oversized batch strike
    const s1 = await connectClient(baseUrl, u1.accessToken);
    const s2 = await connectClient(baseUrl, u2.accessToken);

    const roomRes = await request(app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${u1.accessToken}`)
      .send({ mode: 'QUOTES', maxPlayers: 4 });
    const code = roomRes.body.data.code;
    await emitAck(s1, 'room:join', { code });
    await emitAck(s2, 'room:join', { code });

    const s1StartP = waitForEvent(s1, 'race:start');
    await emitAck(s1, 'host:start', {});
    const start1 = await s1StartP;
    await new Promise((r) => setTimeout(r, Math.max(0, start1.startAt - Date.now()) + 30));

    // Oversized batch (> 60 keys) rejected cleanly
    const tooMany = Array.from({ length: 65 }, (_, i) => ({ k: 'a', t: 150 + i }));
    const badBatch = await emitAck(s2, 'race:keys', {
      raceId: start1.raceId,
      seq: 0,
      keys: tooMany,
    });
    expect(badBatch.ok).toBe(false);

    // u1 finishes while u2 stays idle -> RACE_END_AFTER_FIRST_MS closes the race automatically
    const finP = waitForEvent(s1, 'race:final');
    const keys = start1.text.split('').map((k, i) => ({ k, t: 160 + i * 20 }));
    for (let seq = 0, i = 0; i < keys.length; i += 45, seq += 1) {
      await emitAck(s1, 'race:keys', {
        raceId: start1.raceId,
        seq,
        keys: keys.slice(i, i + 45),
      });
    }
    const fin1 = await finP;
    expect(fin1.results.find((r) => r.userId === u1.user.id).dnf).toBe(false);
    expect(fin1.results.find((r) => r.userId === u2.user.id).dnf).toBe(true);

    // Wait for WAITING reset then test RACE_HARD_CAP_MS with nobody typing
    await new Promise((r) => setTimeout(r, 200));
    CONSTANTS.RACE_HARD_CAP_MS = 250;
    const s1HardStartP = waitForEvent(s1, 'race:start');
    const finHardP = waitForEvent(s1, 'race:final');
    await emitAck(s1, 'host:start', {});
    await s1HardStartP;

    const finHard = await finHardP;
    expect(finHard.results.every((r) => r.dnf === true)).toBe(true);

    s1.disconnect();
    s2.disconnect();
    await new Promise((r) => setTimeout(r, 200));
    expect(container.realtime.roomStore.count()).toBe(0);
  });
});
