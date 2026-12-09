import { describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createContainer } from '../../src/container.js';
import { seedDatabase } from '../../scripts/seed.js';
import { TextModel } from '../../src/models/Text.js';
import { runCheatDemo } from '../../loadtest/cheatbot.js';
import { runLoadTest } from '../../loadtest/bot.js';

describe('P9 Seed, CheatBot & 50-Racer Load Test', () => {
  it('seeds 63 texts, 10 users, 155+ races, 2 OPEN flags idempotently', async () => {
    const mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    try {
      const container = createContainer();
      const first = await seedDatabase(container, { reset: true });
      expect(first.users).toBe(10);
      expect(first.texts).toBe(63);
      expect(first.races).toBeGreaterThanOrEqual(155);
      expect(first.flags).toBe(2);

      const activeCount = await TextModel.countDocuments({ status: 'ACTIVE' });
      const pendingCount = await TextModel.countDocuments({ status: 'PENDING' });
      expect(activeCount).toBe(60);
      expect(pendingCount).toBe(3);

      // Idempotent second run does not duplicate records
      const second = await seedDatabase(container, { reset: false });
      expect(second.users).toBe(10);
      expect(second.texts).toBe(63);
      expect(second.races).toBe(first.races);
      expect(second.flags).toBe(2);
    } finally {
      await mongoose.disconnect();
      await mongod.stop();
    }
  }, 60_000);

  it('cheatbot flags at 400 WPM and stays absent from leaderboard', async () => {
    const out = await runCheatDemo();
    expect(out.result.flagged).toBe(true);
    expect(out.result.reasons).toContain('SPEED_CEILING');
    expect(out.result.reasons).toContain('LOW_VARIANCE');
    expect(out.excludedFromLeaderboard).toBe(true);
  }, 60_000);

  it('50-racer / 7-room load test stays < 150ms p95 with 0 spectator leaks and 0 orphan rooms', async () => {
    const report = await runLoadTest({ racerCount: 50, spectatorCount: 2 });
    expect(report.racers).toBe(50);
    expect(report.rooms).toBe(7);
    expect(report.p95Ms).toBeLessThan(150);
    expect(report.errors).toBe(0);
    expect(report.spectatorTextsLeaked).toBe(0);
    expect(report.remainingRooms).toBe(0);
  }, 90_000);
});
