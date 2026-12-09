import http from 'node:http';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { CONSTANTS } from '../src/config/constants.js';
import { createBaseApp } from '../src/app.js';
import { createContainer } from '../src/container.js';
import { seedDatabase } from '../scripts/seed.js';

/**
 * CheatBot demo: registers a user, types ~400 WPM with constant 30 ms intervals,
 * prints the flagged `race:result` + reasons, and verifies exclusion from `/api/v1/leaderboard`.
 */
export async function runCheatDemo() {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const origCd = CONSTANTS.PRACTICE_COUNTDOWN_MS;
  const origFinal = CONSTANTS.FINAL_SEQ_WAIT_MS;
  CONSTANTS.PRACTICE_COUNTDOWN_MS = 350;
  CONSTANTS.FINAL_SEQ_WAIT_MS = 80;

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  const container = createContainer();
  await seedDatabase(container);

  const app = createBaseApp({ mountRoutes: container.mountRoutes });
  const server = http.createServer(app);
  container.attachRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'CheatDemo400',
      email: 'cheatdemo@example.com',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;
    const sock = ioc(baseUrl, { auth: { token }, transports: ['websocket'] });
    await new Promise((res) => sock.once('connect', res));

    const textsRes = await request(app).get('/api/v1/texts?mode=QUOTES');
    const textId = textsRes.body.data.items[0].id;

    const startP = new Promise((res) => sock.once('race:start', res));
    sock.emit('practice:start', { textId, ghost: 'none', stopOnError: true }, () => {});
    const started = await startP;

    await new Promise((r) => setTimeout(r, Math.max(0, started.startAt - Date.now() + 20)));
    const botKeys = started.text.split('').map((k, i) => ({ k, t: 150 + i * 30 }));
    await new Promise((r) => setTimeout(r, botKeys[botKeys.length - 1].t + 100));

    const resultP = new Promise((res) => sock.once('race:result', res));
    for (let i = 0, seq = 0; i < botKeys.length; i += 60, seq += 1) {
      await new Promise((res) =>
        sock.emit('race:keys', { raceId: started.raceId, seq, keys: botKeys.slice(i, i + 60) }, res)
      );
    }

    const result = await resultP;
    const lbRes = await request(app).get('/api/v1/leaderboard?period=alltime&mode=QUOTES');
    const inBoard = lbRes.body.data.items.some((r) => r.username === 'CheatDemo400');

    sock.disconnect();
    return { result, excludedFromLeaderboard: !inBoard };
  } finally {
    CONSTANTS.PRACTICE_COUNTDOWN_MS = origCd;
    CONSTANTS.FINAL_SEQ_WAIT_MS = origFinal;
    container.realtime.roomManager.clearAllRooms();
    container.realtime.getSocketCtx()?.io.close();
    await new Promise((r) => server.close(r));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCheatDemo()
    .then((out) => {
      console.log('CheatBot Result:', {
        flagged: out.result.flagged,
        reasons: out.result.reasons,
        netWpm: out.result.netWpm,
        excludedFromLeaderboard: out.excludedFromLeaderboard,
      });
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
