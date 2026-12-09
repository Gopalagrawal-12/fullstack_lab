import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { CONSTANTS } from '../config/constants.js';
import { env } from '../config/env.js';
import { isProfane, sanitizeUser } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';

function hashOpaque(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createAuthService({ userRepo, tokenRepo, onClaimAttach }) {
  function signAccessToken(payload) {
    const ttl =
      payload.role === 'GUEST' ? env.GUEST_TOKEN_TTL_SEC : env.ACCESS_TOKEN_TTL_SEC;
    return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: ttl });
  }

  async function issueRefreshPair(user, familyId = crypto.randomUUID()) {
    const rawRefresh = crypto.randomBytes(40).toString('hex');
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    await tokenRepo.createRefresh({
      tokenHash: hashOpaque(rawRefresh),
      userId: user._id,
      familyId,
      expiresAt,
    });
    const accessToken = signAccessToken({
      sub: String(user._id),
      role: user.role,
      username: user.username,
    });
    return { accessToken, rawRefresh };
  }

  return {
    verifyAccessToken(token) {
      try {
        return jwt.verify(token, env.JWT_ACCESS_SECRET);
      } catch {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Access token missing, invalid, or expired.',
        });
      }
    },

    async register({ username, email, password }) {
      if (isProfane(username)) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          httpStatus: 400,
          message: 'Validation failed.',
          details: { username: 'Username contains disallowed language.' },
        });
      }

      const [byEmail, byName] = await Promise.all([
        userRepo.findByEmail(email),
        userRepo.findByUsername(username),
      ]);
      if (byEmail || byName) {
        throw new AppError({
          code: ERROR_CODES.CONFLICT,
          httpStatus: 409,
          message: byEmail ? 'Email already registered.' : 'Username already taken.',
          details: byEmail
            ? { email: 'Email already registered.' }
            : { username: 'Username already taken.' },
        });
      }

      const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
      const user = await userRepo.create({ username, email, passwordHash, role: 'RACER' });
      const { accessToken, rawRefresh } = await issueRefreshPair(user);
      return { user: sanitizeUser(user), accessToken, rawRefresh };
    },

    async login({ email, password }) {
      const user = await userRepo.findByEmail(email);
      // Use identical error for bad email vs bad password (account enumeration guard)
      if (!user) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Invalid email or password.',
        });
      }

      const match = await bcrypt.compare(password, user.passwordHash);
      if (!match) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Invalid email or password.',
        });
      }

      if (user.isBanned) {
        throw new AppError({
          code: ERROR_CODES.BANNED,
          httpStatus: 403,
          message: 'Account has been banned by stewards.',
        });
      }

      const { accessToken, rawRefresh } = await issueRefreshPair(user);
      return { user: sanitizeUser(user), accessToken, rawRefresh };
    },

    async guest({ nickname }) {
      const cleaned = String(nickname || '').trim();
      if (!CONSTANTS.NICKNAME_REGEX.test(cleaned) || isProfane(cleaned)) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          httpStatus: 400,
          message: 'Invalid guest nickname.',
          details: { nickname: 'Must be 3-16 clean alphanumeric/space/_/- chars.' },
        });
      }
      const guestId = `guest_${crypto.randomUUID()}`;
      const accessToken = signAccessToken({
        sub: guestId,
        role: 'GUEST',
        username: cleaned,
      });
      return {
        user: { id: guestId, username: cleaned, role: 'GUEST' },
        accessToken,
      };
    },

    async refresh(rawRefresh) {
      if (!rawRefresh) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Refresh token missing.',
        });
      }

      const tokenHash = hashOpaque(rawRefresh);
      const record = await tokenRepo.findRefreshByHash(tokenHash);
      if (!record) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Invalid refresh token.',
        });
      }

      // Reuse detection: any replay of an already-rotated token revokes the entire family (D16)
      if (record.revokedAt) {
        await tokenRepo.revokeFamily(record.familyId);
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Refresh token reuse detected. Session revoked.',
        });
      }

      if (record.expiresAt.getTime() <= Date.now()) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Refresh token expired.',
        });
      }

      const user = await userRepo.findById(record.userId);
      if (!user) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'Account not found.',
        });
      }
      if (user.isBanned) {
        await tokenRepo.revokeFamily(record.familyId);
        throw new AppError({
          code: ERROR_CODES.BANNED,
          httpStatus: 403,
          message: 'Account has been banned.',
        });
      }

      const nextRaw = crypto.randomBytes(40).toString('hex');
      const nextHash = hashOpaque(nextRaw);
      await tokenRepo.markRefreshReplaced(record._id, nextHash);
      await tokenRepo.createRefresh({
        tokenHash: nextHash,
        userId: user._id,
        familyId: record.familyId,
        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      });

      const accessToken = signAccessToken({
        sub: String(user._id),
        role: user.role,
        username: user.username,
      });

      return { user: sanitizeUser(user), accessToken, rawRefresh: nextRaw };
    },

    async logout(rawRefresh) {
      if (!rawRefresh) return;
      const record = await tokenRepo.findRefreshByHash(hashOpaque(rawRefresh));
      if (record) {
        await tokenRepo.revokeFamily(record.familyId);
      }
    },

    async getMe(principal) {
      if (principal.role === 'GUEST') {
        return { id: principal.id, username: principal.username, role: 'GUEST' };
      }
      const user = await userRepo.findById(principal.id);
      if (!user) {
        throw new AppError({
          code: ERROR_CODES.UNAUTHENTICATED,
          httpStatus: 401,
          message: 'User no longer exists.',
        });
      }
      return sanitizeUser(user);
    },

    async createClaimToken({ raceId, guestId, guestName, resultId }) {
      const raw = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + CONSTANTS.CLAIM_TOKEN_TTL_HOURS * 3_600_000);
      await tokenRepo.createClaim({
        tokenHash: hashOpaque(raw),
        raceId,
        guestId,
        guestName,
        resultId: resultId || null,
        expiresAt,
      });
      return jwt.sign({ claim: raw, raceId: String(raceId), guestId }, env.JWT_CLAIM_SECRET, {
        expiresIn: `${CONSTANTS.CLAIM_TOKEN_TTL_HOURS}h`,
      });
    },

    async claim({ userId, claimToken }) {
      let decoded;
      try {
        decoded = jwt.verify(claimToken, env.JWT_CLAIM_SECRET);
      } catch {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          httpStatus: 400,
          message: 'Invalid or expired claim token.',
        });
      }
      const claimed = await tokenRepo.consumeClaim(hashOpaque(decoded.claim), userId);
      if (!claimed) {
        throw new AppError({
          code: ERROR_CODES.CONFLICT,
          httpStatus: 409,
          message: 'Claim token already used or expired.',
        });
      }
      if (onClaimAttach) {
        await onClaimAttach({
          userId,
          raceId: claimed.raceId,
          guestId: claimed.guestId,
          resultId: claimed.resultId,
        });
      }
      return { raceId: String(claimed.raceId), claimed: true };
    },
  };
}
