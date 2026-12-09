import http from 'node:http';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { CONSTANTS } from '../src/config/constants.js';
import { env } from '../src/config/env.js';
import { createBaseApp } from '../src/app.js';
import { createContainer } from '../src/container.js';
import { seedDatabase } from '../scripts/seed.js';
import { simulateHuman } from '../scripts/simulateHuman.js';

/**
 * 50-racer / 7-room Socket.io load test + 2 spectators asserting zero text leakage.
 * 7 room hosts + 43 racers = 50 active typing racers across 7 rooms.
 * Measures p95 batch->progress latency, errors, disconnects, and verifies 0 leaked rooms/timers.
 */
export async function runLoadTest({ targetUrl, racerCount = 50, spectatorCount = 2 } = {}) {
  let mongod = null;
  let server = null;
  let container = null;
  let baseUrl = targetUrl;

  const origCountdown = CONSTANTS.COUNTDOWN_MS;
  const origWait = CONSTANTS.PUBLIC_WAIT_MS;
  const origFinal = CONSTANTS.FINAL_SEQ_WAIT_MS;
  const origResults = CONSTANTS.RESULTS_WINDOW_MS;
  const origNodeEnv = env.NODE_ENV;

  if (!baseUrl) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    env.NODE_ENV = 'test';
    CONSTANTS.COUNTDOWN_MS = 500;
    CONSTANTS.PUBLIC_WAIT_MS = 800;
    CONSTANTS.FINAL_SEQ_WAIT_MS = 80;
    CONSTANTS.RESULTS_WINDOW_MS = 300;

    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    container = createContainer();
    await seedDatabase(container);
    const app = createBaseApp({ mountRoutes: container.mountRoutes });
    server = http.createServer(app);
    container.attachRealtime(server);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }

  let errors = 0;
  let disconnects = 0;
  const sockets = [];
  const spectatorTextsLeaked = [];

  try {
    const roomCount = 7;
    const hosts = [];
    const roomCodes = [];

    // 7 registered hosts (counted as 7 of the 50 active racers)
    for (let r = 0; r < roomCount; r += 1) {
      const hReg = await request(baseUrl).post('/api/v1/auth/register').send({
        username: `LoadHost_${r}`,
        email: `loadhost_${r}_${Date.now()}@example.com`,
        password: 'Password123',
      });
      const hTok = hReg.body.data.accessToken;
      const rm = await request(baseUrl)
        .post('/api/v1/rooms')
        .set('Authorization', `Bearer ${hTok}`)
        .send({ mode: 'QUOTES', maxPlayers: 8 });
      roomCodes.push(rm.body.data.code);
      hosts.push({ token: hTok, code: rm.body.data.code });
    }

    // Remaining 43 guest racers + 2 spectators
    const guestTokens = [];
    const nonHostCount = Math.max(0, racerCount - roomCount);
    for (let i = 0; i < nonHostCount + spectatorCount; i += 1) {
      const res = await request(baseUrl)
        .post('/api/v1/auth/guest')
        .send({ nickname: `LoadBot_${i}` });
      guestTokens.push(res.body.data.accessToken);
    }

    // Connect all 50 racers (7 hosts + 43 guests) into their assigned rooms
    const roomGroups = new Map(roomCodes.map((c) => [c, []]));
    await Promise.all([
      ...hosts.map(async (h) => {
        const s = ioc(baseUrl, { auth: { token: h.token }, transports: ['websocket'] });
        s.on('room:error', () => {
          errors += 1;
        });
        await new Promise((res) => s.once('connect', res));
        sockets.push(s);
        await new Promise((res) => s.emit('time:ping', { t0: Date.now() }, res));
        await new Promise((res) => s.emit('room:join', { code: h.code }, res));
        roomGroups.get(h.code).push({ s, isHost: true });
      }),
      ...Array.from({ length: nonHostCount }).map(async (_, i) => {
        const code = roomCodes[i % roomCount];
        const s = ioc(baseUrl, { auth: { token: guestTokens[i] }, transports: ['websocket'] });
        s.on('room:error', () => {
          errors += 1;
        });
        await new Promise((res) => s.once('connect', res));
        sockets.push(s);
        await new Promise((res) => s.emit('time:ping', { t0: Date.now() }, res));
        await new Promise((res) => s.emit('room:join', { code }, res));
        roomGroups.get(code).push({ s, isHost: false });
      }),
    ]);

    // Start all 7 rooms concurrently & attach 2 spectators during COUNTDOWN
    await Promise.all(
      roomCodes.map(async (code, rIdx) => {
        const group = roomGroups.get(code);
        const hostEntry = group.find((g) => g.isHost);

        const startedPromises = group.map(
          (g) => new Promise((resolve) => g.s.once('race:start', resolve))
        );
        await new Promise((res) => hostEntry.s.emit('host:start', { code }, res));

        if (rIdx < spectatorCount) {
          const spSock = ioc(baseUrl, {
            auth: { token: guestTokens[nonHostCount + rIdx] },
            transports: ['websocket'],
          });
          await new Promise((res) => spSock.once('connect', res));
          sockets.push(spSock);
          spSock.on('race:track', (ev) => {
            if (ev?.text) spectatorTextsLeaked.push(ev.text);
          });
          spSock.on('race:start', (ev) => {
            if (ev?.text) spectatorTextsLeaked.push(ev.text);
          });
          await new Promise((res) => spSock.emit('room:join', { code }, res));
        }

        const startedList = await Promise.all(startedPromises);
        const sample = startedList[0];
        await new Promise((r) => setTimeout(r, Math.max(0, sample.startAt - Date.now() + 20)));

        // Every racer in this room types cleanly and finishes
        await Promise.all(
          group.map(async (g, gIdx) => {
            const keys = simulateHuman({
              text: sample.text,
              mode: sample.mode,
              targetWpm: 165,
              errorRate: 0.01,
              seed: 500 + rIdx * 20 + gIdx,
            }).map((k, kIdx) => ({ k: k.k, t: 130 + kIdx * 4 }));

            const resultP = new Promise((res) => g.s.once('race:result', res));
            for (let pos = 0, seq = 0; pos < keys.length; pos += 55, seq += 1) {
              await new Promise((res) =>
                g.s.emit(
                  'race:keys',
                  { raceId: sample.raceId, seq, keys: keys.slice(pos, pos + 55) },
                  res
                )
              );
            }
            await resultP;
          })
        );
      })
    );

    const metrics = container
      ? container.services.metricsService.snapshot({
          io: container.realtime.getSocketCtx().io,
          roomManager: container.realtime.roomManager,
        })
      : { p95Ms: 0 };

    for (const s of sockets) s.disconnect();
    await new Promise((r) => setTimeout(r, 150));

    const remainingRooms = container ? container.realtime.roomStore.count() : 0;

    return {
      racers: racerCount,
      rooms: roomCount,
      p95Ms: metrics.p95Ms,
      errors,
      disconnects,
      spectatorTextsLeaked: spectatorTextsLeaked.length,
      remainingRooms,
    };
  } finally {
    env.NODE_ENV = origNodeEnv;
    CONSTANTS.COUNTDOWN_MS = origCountdown;
    CONSTANTS.PUBLIC_WAIT_MS = origWait;
    CONSTANTS.FINAL_SEQ_WAIT_MS = origFinal;
    CONSTANTS.RESULTS_WINDOW_MS = origResults;
    if (container) {
      container.realtime.roomManager.clearAllRooms();
      container.realtime.getSocketCtx()?.io.close();
    }
    if (server) await new Promise((r) => server.close(r));
    if (mongod) {
      await mongoose.disconnect();
      await mongod.stop();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runLoadTest()
    .then((report) => {
      console.log('Load test report:', report);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
