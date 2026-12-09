import { http } from '../http.js';

export const homeApi = {
  getSummary(mode) {
    return http('/home/summary', { query: { mode } });
  },
};

export const roomsApi = {
  create(body) {
    return http('/rooms', { method: 'POST', body });
  },
};

export const textsApi = {
  list(query) {
    return http('/texts', { query });
  },
  listMine() {
    return http('/texts/mine');
  },
  submit(body) {
    return http('/texts', { method: 'POST', body });
  },
};

export const usersApi = {
  getStats(username) {
    return http(`/users/${encodeURIComponent(username)}/stats`);
  },
  getRaces(username, query) {
    return http(`/users/${encodeURIComponent(username)}/races`, { query });
  },
  getWeakKeys() {
    return http('/users/me/weak-keys');
  },
  getPersonalBests() {
    return http('/users/me/personal-bests');
  },
  updateSettings(body) {
    return http('/users/me/settings', { method: 'PATCH', body });
  },
};

export const racesApi = {
  getById(raceId) {
    return http(`/races/${encodeURIComponent(raceId)}`);
  },
  getReplay(raceId, userId) {
    return http(`/races/${encodeURIComponent(raceId)}/replay/${encodeURIComponent(userId)}`);
  },
};

export const leaderboardApi = {
  list(query) {
    return http('/leaderboard', { query });
  },
  me(query) {
    return http('/leaderboard/me', { query });
  },
};

export const adminApi = {
  getRooms() {
    return http('/admin/rooms');
  },
  getMetrics() {
    return http('/admin/metrics');
  },
  getTexts(query) {
    return http('/admin/texts', { query });
  },
  createText(body) {
    return http('/admin/texts', { method: 'POST', body });
  },
  updateText(id, body) {
    return http(`/admin/texts/${encodeURIComponent(id)}`, { method: 'PATCH', body });
  },
  getFlags(query) {
    return http('/admin/flags', { query });
  },
  getFlag(id) {
    return http(`/admin/flags/${encodeURIComponent(id)}`);
  },
  resolveFlag(id, body) {
    return http(`/admin/flags/${encodeURIComponent(id)}`, { method: 'PATCH', body });
  },
  getUsers(query) {
    return http('/admin/users', { query });
  },
  updateUser(id, body) {
    return http(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body });
  },
};
