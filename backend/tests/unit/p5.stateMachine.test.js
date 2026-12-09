import { describe, expect, it } from 'vitest';
import { CONSTANTS } from '../../src/config/constants.js';
import { generateRoomCode, transitionRoomStatus } from '../../src/realtime/roomManager.js';
import { createSocketRateLimiter } from '../../src/realtime/rateLimiter.js';
import { AppError } from '../../src/utils/AppError.js';

describe('P5 Room State Machine, Codes & Socket Rate Limiter', () => {
  it('enforces legal and illegal room state transitions', () => {
    const room = { status: 'WAITING' };
    expect(() => transitionRoomStatus(room, 'FINISHED')).toThrow(AppError);
    expect(transitionRoomStatus(room, 'COUNTDOWN')).toBe('COUNTDOWN');
    expect(() => transitionRoomStatus(room, 'FINISHED')).toThrow(AppError);
    expect(transitionRoomStatus(room, 'RUNNING')).toBe('RUNNING');
    expect(() => transitionRoomStatus(room, 'COUNTDOWN')).toThrow(AppError);
    expect(transitionRoomStatus(room, 'FINISHED')).toBe('FINISHED');
    expect(transitionRoomStatus(room, 'WAITING')).toBe('WAITING');
  });

  it('generates 6-char codes excluding look-alike characters', () => {
    for (let i = 0; i < 30; i += 1) {
      const code = generateRoomCode();
      expect(code).toHaveLength(CONSTANTS.ROOM_CODE_LENGTH);
      expect(code).not.toMatch(/[0O1IL]/);
    }
  });

  it('enforces 10 batches/s token bucket and records strikes', () => {
    let now = 1000;
    const rl = createSocketRateLimiter({ maxPerSec: 10, nowFn: () => now });
    for (let i = 0; i < 10; i += 1) {
      expect(rl.consume('s1').allowed).toBe(true);
    }
    const denied = rl.consume('s1');
    expect(denied.allowed).toBe(false);
    expect(denied.strikes).toBe(1);

    // 500ms later -> 5 tokens refilled
    now += 500;
    expect(rl.consume('s1').allowed).toBe(true);
  });
});
