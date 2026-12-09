import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createBaseApp } from '../../src/app.js';
import { createContainer } from '../../src/container.js';

describe('P3 Texts REST & D1 Metadata Enforcement', () => {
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

  it('submits PENDING text, dedupes by hash, and GET /texts returns ACTIVE metadata without body', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      username: 'Author01',
      email: 'author@example.com',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken;

    const secretBody =
      'Precision braking into Turn One determines your exit speed down the long back straightaway every lap.';
    const sub = await request(app)
      .post('/api/v1/texts')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'QUOTES', title: 'Turn One', body: secretBody });

    expect(sub.status).toBe(201);
    expect(sub.body.data.status).toBe('PENDING');

    // Duplicate hash rejected with 409 CONFLICT
    const dup = await request(app)
      .post('/api/v1/texts')
      .set('Authorization', `Bearer ${token}`)
      .send({ mode: 'QUOTES', title: 'Turn One Copy', body: secretBody });
    expect(dup.status).toBe(409);

    // Public GET /texts must not return PENDING text
    const pub1 = await request(app).get('/api/v1/texts');
    expect(pub1.status).toBe(200);
    expect(pub1.body.data.items).toHaveLength(0);

    // Approve text -> now listed in GET /texts, STILL without body
    await container.services.textService.adminUpdate(sub.body.data.id, { status: 'ACTIVE' });
    const pub2 = await request(app).get('/api/v1/texts?mode=QUOTES');
    expect(pub2.status).toBe(200);
    expect(pub2.body.data.items).toHaveLength(1);
    expect(pub2.body.data.items[0].body).toBeUndefined();
    expect(JSON.stringify(pub2.body)).not.toContain(secretBody);

    // /texts/mine shows author's submissions
    const mine = await request(app)
      .get('/api/v1/texts/mine')
      .set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.data.items).toHaveLength(1);
  });
});
