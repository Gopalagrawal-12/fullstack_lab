import { io } from 'socket.io-client';
import { config } from '../config.js';
import { copy } from '../copy.js';
import { useAuthStore } from '../stores/authStore.js';
import { useRoomStore } from '../stores/roomStore.js';
import { refreshSessionSingleFlight } from '../api/http.js';
import { SOCKET_EVENTS } from './events.js';

/** @type {import('socket.io-client').Socket | null} */
let socketInstance = null;

/**
 * Get or create the single shared Socket.IO v4 client instance.
 * Uses a callback for `auth` so reconnects always send the latest in-memory access token.
 */
export function getSocket() {
  if (socketInstance) return socketInstance;

  socketInstance = io(config.socketUrl, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 600,
    reconnectionDelayMax: 5000,
    auth: (cb) => {
      cb({ token: useAuthStore.getState().accessToken });
    },
  });

  socketInstance.on('connect', () => {
    useRoomStore.getState().setConnected(true);
  });

  socketInstance.on('disconnect', () => {
    useRoomStore.getState().setConnected(false);
  });

  socketInstance.on(SOCKET_EVENTS.AUTH_EXPIRING, async () => {
    const nextToken = await refreshSessionSingleFlight();
    if (nextToken && socketInstance?.connected) {
      socketInstance.emit(SOCKET_EVENTS.AUTH_RENEW, { token: nextToken });
    } else {
      window.dispatchEvent(new CustomEvent('typerace:session-expired-in-race'));
    }
  });

  return socketInstance;
}

export function connectSocket() {
  const s = getSocket();
  const token = useAuthStore.getState().accessToken;
  if (!token) return s;
  if (!s.connected) {
    s.connect();
  }
  return s;
}

export function reconnectWithFreshAuth() {
  const s = getSocket();
  const token = useAuthStore.getState().accessToken;
  if (!token) return s;
  if (s.connected) {
    s.disconnect();
  }
  s.connect();
  return s;
}

export function disconnectSocket() {
  if (socketInstance?.connected) {
    socketInstance.disconnect();
  }
}

/**
 * Emit a client -> server event with a 5 s ack timeout wrapper returning { ok, data | error }.
 * Automatically waits briefly for socket connect if the handshake is still opening.
 * @template T
 * @param {string} event
 * @param {unknown} [payload]
 * @param {number} [timeoutMs]
 * @returns {Promise<{ ok: true, data: T } | { ok: false, error: { code: string, message: string } }>}
 */
export function emitWithAck(event, payload = {}, timeoutMs = 5000) {
  const s = connectSocket();

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        error: { code: 'TIMEOUT', message: copy.errors.TIMEOUT },
      });
    }, timeoutMs);

    const doEmit = () => {
      try {
        s.emit(event, payload, (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (response && typeof response === 'object' && 'ok' in response) {
            resolve(response);
          } else if (response && response.error) {
            resolve({ ok: false, error: response.error });
          } else {
            resolve({ ok: true, data: /** @type {T} */ (response) });
          }
        });
      } catch (err) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: false,
          error: { code: 'NETWORK_ERROR', message: err?.message || copy.errors.NETWORK_ERROR },
        });
      }
    };

    if (s.connected) {
      doEmit();
    } else {
      const onConn = () => {
        s.off('connect_error', onConnErr);
        doEmit();
      };
      const onConnErr = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        s.off('connect', onConn);
        resolve({
          ok: false,
          error: {
            code: err?.message || 'UNAUTHENTICATED',
            message: err?.message || copy.errors.NETWORK_ERROR,
          },
        });
      };
      s.once('connect', onConn);
      s.once('connect_error', onConnErr);
    }
  });
}

/** Test-only reset hook */
export function _setSocketForTest(mockSocket) {
  socketInstance = mockSocket;
}
