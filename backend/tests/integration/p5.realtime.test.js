import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioc } from 'socket.io-client';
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
  return new Promise((resolve) => {
    socket.emit(event, payload, resolve);
  });
}

describe('P5 Realtime Handshake, Clock, Private Rooms, Kick & Cleanup', () => {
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
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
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

  it('rejects unauthenticated handshake, supports time:ping & auth:renew, host kick & cleanup', async () => {
    await expect(connectClient(baseUrl, '')).rejects.toThrow();

    const r1 = await request(app).post('/api/v1/auth/register').send({
      username: 'HostRacer',
      email: 'host@example.com',
      password: 'Password123',
    });
    const r2 = await request(app).post('/api/v1/auth/register').send({
      username: 'GuestTarget',
      email: 'target@example.com',
      password: 'Password123',
    });

    const tok1 = r1.body.data.accessToken;
    const tok2 = r2.body.data.accessToken;

    const roomRes = await request(app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${tok1}`)
      .send({ mode: 'CODE', maxPlayers: 4 });
    expect(roomRes.status).toBe(201);
    const code = roomRes.body.data.code;

    const sock1 = await connectClient(baseUrl, tok1);
    const sock2 = await connectClient(baseUrl, tok2);

    // Clock ping returns serverNow synchronously
    const ping = await emitAck(sock1, 'time:ping', { t0: 12345 });
    expect(ping.ok).toBe(true);
    expect(ping.data.t0).toBe(12345);
    expect(typeof ping.data.serverNow).toBe('number');

    // Token renewal without disconnect
    const renew = await emitAck(sock1, 'auth:renew', { token: tok1 });
    expect(renew.ok).toBe(true);

    // Both join private room
    expect((await emitAck(sock1, 'room:join', { code })).ok).toBe(true);
    expect((await emitAck(sock2, 'room:join', { code })).ok).toBe(true);

    // Host kicks player 2 -> barred from rejoining
    const kickedPromise = new Promise((resolve) => sock2.once('room:kicked', resolve));
    const kickAck = await emitAck(sock1, 'host:kick', { code, userId: r2.body.data.user.id });
    expect(kickAck.ok).toBe(true);
    await kickedPromise;

    const rejoin = await emitAck(sock2, 'room:join', { code });
    expect(rejoin.ok).toBe(false);
    expect(rejoin.error.code).toBe('FORBIDDEN');

    // Empty room destroys cleanly with 0 rooms left
    await emitAck(sock1, 'room:leave', { code });
    expect(container.realtime.roomStore.count()).toBe(0);

    sock1.disconnect();
    sock2.disconnect();
  });
});
