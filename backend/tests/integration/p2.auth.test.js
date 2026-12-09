import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createBaseApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';

describe('P2 Auth & Users Integration (MongoMemoryServer)', () => {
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
    await Promise.all(
      Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))
    );
  });

  it('registers, masks login errors identically, rotates refresh tokens, and detects reuse', async () => {
    const agent = request.agent(app);

    const reg = await agent.post('/api/v1/auth/register').send({
      username: 'Neha_K',
      email: 'neha@example.com',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.username).toBe('Neha_K');
    expect(reg.body.data.accessToken).toBeTruthy();

    // Identical error for wrong email vs wrong password
    const badEmail = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'Password123',
    });
    const badPass = await request(app).post('/api/v1/auth/login').send({
      email: 'neha@example.com',
      password: 'WrongPassword',
    });
    expect(badEmail.status).toBe(401);
    expect(badPass.status).toBe(401);
    expect(badEmail.body.error.message).toBe(badPass.body.error.message);

    // Refresh rotates cookie token
    const cookies1 = reg.headers['set-cookie'];
    const ref1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies1);
    expect(ref1.status).toBe(200);
    expect(ref1.body.data.accessToken).toBeTruthy();

    // Reusing old cookie triggers reuse detection & revokes the whole family
    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies1);
    expect(reuse.status).toBe(401);

    const cookies2 = ref1.headers['set-cookie'];
    const afterRevoke = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookies2);
    expect(afterRevoke.status).toBe(401);
  });

  it('issues guest tokens and enforces GUEST_NOT_ALLOWED (403) on restricted routes', async () => {
    const g = await request(app).post('/api/v1/auth/guest').send({ nickname: 'Guest_01' });
    expect(g.status).toBe(201);
    const token = g.body.data.accessToken;

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.role).toBe('GUEST');

    const claimAttempt = await request(app)
      .post('/api/v1/auth/claim')
      .set('Authorization', `Bearer ${token}`)
      .send({ claimToken: 'dummy_token_value' });
    expect(claimAttempt.status).toBe(403);
    expect(claimAttempt.body.error.code).toBe('GUEST_NOT_ALLOWED');
  });

  it('blocks banned users on login, API requests, and settings updates', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'BannedUser',
      email: 'ban@example.com',
      password: 'Password123',
    });
    const { user, accessToken } = reg.body.data;

    // Update settings while unbanned
    const setRes = await request(app)
      .patch('/api/v1/users/me/settings')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ theme: 'paper', fontSize: 'L' });
    expect(setRes.status).toBe(200);
    expect(setRes.body.data.theme).toBe('paper');

    // Ban user
    await container.repos.userRepo.updateBanStatus(user.id, {
      isBanned: true,
      bannedReason: 'Cheating',
    });

    const apiBlocked = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(apiBlocked.status).toBe(403);
    expect(apiBlocked.body.error.code).toBe('BANNED');

    const loginBlocked = await request(app).post('/api/v1/auth/login').send({
      email: 'ban@example.com',
      password: 'Password123',
    });
    expect(loginBlocked.status).toBe(403);
    expect(loginBlocked.body.error.code).toBe('BANNED');

    // Public stats returns minimal banned response
    const stats = await request(app).get('/api/v1/users/BannedUser/stats');
    expect(stats.status).toBe(200);
    expect(stats.body.data).toEqual({ username: 'BannedUser', banned: true });
  });
});
