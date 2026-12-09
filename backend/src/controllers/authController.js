import { env } from '../config/env.js';
import { sendOk } from '../utils/response.js';

const REFRESH_COOKIE = 'tr_refresh';

function setRefreshCookie(res, token) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
    path: '/api/v1/auth',
  });
}

function clearRefreshCookie(res) {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/v1/auth',
  });
}

export function createAuthController({ authService }) {
  return {
    register: async (req, res) => {
      const { user, accessToken, rawRefresh } = await authService.register(req.body);
      setRefreshCookie(res, rawRefresh);
      return sendOk(res, { user, accessToken }, 'Registered', 201);
    },

    login: async (req, res) => {
      const { user, accessToken, rawRefresh } = await authService.login(req.body);
      setRefreshCookie(res, rawRefresh);
      return sendOk(res, { user, accessToken });
    },

    guest: async (req, res) => {
      const data = await authService.guest(req.body);
      return sendOk(res, data, undefined, 201);
    },

    refresh: async (req, res) => {
      const raw = req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
      const { user, accessToken, rawRefresh } = await authService.refresh(raw);
      setRefreshCookie(res, rawRefresh);
      return sendOk(res, { user, accessToken });
    },

    logout: async (req, res) => {
      const raw = req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken;
      await authService.logout(raw);
      clearRefreshCookie(res);
      return sendOk(res, { loggedOut: true });
    },

    me: async (req, res) => {
      const user = await authService.getMe(req.user);
      return sendOk(res, { user });
    },

    claim: async (req, res) => {
      const data = await authService.claim({
        userId: req.user.id,
        claimToken: req.body.claimToken,
      });
      return sendOk(res, data);
    },
  };
}
