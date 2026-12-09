/**
 * Canonical socket.io event names (client -> server and server -> client).
 */
export const SOCKET_EVENTS = {
  // Client -> Server
  TIME_PING: 'time:ping',
  ROOM_QUICK: 'room:quick',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  HOST_SETTINGS: 'host:settings',
  HOST_START: 'host:start',
  HOST_KICK: 'host:kick',
  PRACTICE_START: 'practice:start',
  RACE_KEYS: 'race:keys',
  RACE_SIGNAL: 'race:signal',
  AUTH_RENEW: 'auth:renew',

  // Server -> Client
  TIME_PONG: 'time:pong',
  ROOM_STATE: 'room:state',
  RACE_COUNTDOWN: 'race:countdown',
  RACE_START: 'race:start',
  RACE_TRACK: 'race:track',
  RACE_PROGRESS: 'race:progress',
  RACE_RESULT: 'race:result',
  RACE_FINAL: 'race:final',
  ROOM_KICKED: 'room:kicked',
  ROOM_ERROR: 'room:error',
  AUTH_EXPIRING: 'auth:expiring',
  SERVER_SHUTDOWN: 'server:shutdown',
};
