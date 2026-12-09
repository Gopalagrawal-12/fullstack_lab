import { config } from '../config.js';
import { copy } from '../copy.js';
import { useAuthStore, registerRefreshHandler } from '../stores/authStore.js';
import { useToastStore } from '../stores/toastStore.js';
import { ApiError } from './errors.js';

/** @type {Promise<string | null> | null} */
let refreshInFlight = null;

/** @type {((returnPath: string) => void) | null} */
let onForceAuthRedirect = null;

export function setAuthRedirectHandler(fn) {
  onForceAuthRedirect = fn;
}

function buildUrl(path, query) {
  const base = config.apiUrl.replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${base}${cleanPath}`, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return url.toString();
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseRetryAfter(res, body) {
  const header = res.headers.get('Retry-After');
  if (header && !Number.isNaN(Number(header))) return Number(header);
  const bodyVal = body?.error?.details?.retryAfter;
  return typeof bodyVal === 'number' ? bodyVal : null;
}

/**
 * Single-flight refresh calling POST /auth/refresh with refresh cookie.
 * Returns the new accessToken or null if refresh failed.
 * @returns {Promise<string | null>}
 */
export async function refreshSessionSingleFlight() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const payload = await parseJsonSafe(res);
      if (!res.ok) {
        return null;
      }
      const data = payload?.data ?? payload;
      const accessToken = data?.accessToken || data?.token;
      if (!accessToken) return null;

      if (data.user) {
        useAuthStore.getState().setSession({ user: data.user, accessToken });
      } else {
        useAuthStore.getState().setAccessToken(accessToken);
      }
      return accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

registerRefreshHandler(async () => {
  const token = await refreshSessionSingleFlight();
  return Boolean(token);
});

/**
 * Core TypeRace HTTP client.
 * - Unwraps `{ success: true, data }` envelopes
 * - Attaches Authorization Bearer token from memory
 * - Retries once after single-flight refresh on 401 UNAUTHENTICATED
 * - Surfaces 429 rate limits as Race Control toasts
 *
 * @template T
 * @param {string} path
 * @param {{
 *   method?: string,
 *   body?: unknown,
 *   query?: Record<string, string | number | boolean | undefined>,
 *   skipAuthRefresh?: boolean,
 *   signal?: AbortSignal,
 * }} [options]
 * @returns {Promise<T>}
 */
export async function http(path, options = {}) {
  const { method = 'GET', body, query, skipAuthRefresh = false, signal } = options;

  const exec = async (tokenOverride) => {
    const token = tokenOverride ?? useAuthStore.getState().accessToken;
    /** @type {Record<string, string>} */
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
      return await fetch(buildUrl(path, query), {
        method,
        credentials: 'include',
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new ApiError({
        code: 'NETWORK_ERROR',
        message: copy.errors.NETWORK_ERROR,
        status: 0,
      });
    }
  };

  let res = await exec();
  let payload = await parseJsonSafe(res);

  if (res.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/')) {
    const errCode = payload?.error?.code || 'UNAUTHENTICATED';
    if (errCode === 'UNAUTHENTICATED') {
      const nextToken = await refreshSessionSingleFlight();
      if (nextToken) {
        res = await exec(nextToken);
        payload = await parseJsonSafe(res);
      } else {
        const returnPath = window.location.pathname + window.location.search;
        useAuthStore.getState().clearSession();
        useAuthStore.getState().setReturnTo(returnPath);
        onForceAuthRedirect?.(returnPath);
      }
    }
  }

  if (!res.ok) {
    const errObj = payload?.error || {};
    const code = errObj.code || (res.status === 429 ? 'RATE_LIMITED' : 'UNKNOWN');
    const retryAfter = res.status === 429 ? parseRetryAfter(res, payload) : null;
    if (res.status === 429) {
      useToastStore.getState().push(copy.toasts.rateLimited(retryAfter), 'warn');
    }
    throw new ApiError({
      code,
      message: errObj.message || copy.errors[code] || copy.errors.UNKNOWN,
      status: res.status,
      details: errObj.details ?? null,
      retryAfter,
    });
  }

  if (payload && typeof payload === 'object' && 'success' in payload && 'data' in payload) {
    return /** @type {T} */ (payload.data);
  }
  return /** @type {T} */ (payload);
}

/** Test-only helper to clear any inflight promise state */
export function _resetHttpStateForTest() {
  refreshInFlight = null;
}
