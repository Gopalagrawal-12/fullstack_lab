import { http } from '../http.js';

export const authApi = {
  login(body) {
    return http('/auth/login', { method: 'POST', body, skipAuthRefresh: true });
  },
  register(body) {
    return http('/auth/register', { method: 'POST', body, skipAuthRefresh: true });
  },
  guest(body) {
    return http('/auth/guest', { method: 'POST', body, skipAuthRefresh: true });
  },
  refresh() {
    return http('/auth/refresh', { method: 'POST', skipAuthRefresh: true });
  },
  logout() {
    return http('/auth/logout', { method: 'POST', skipAuthRefresh: true });
  },
  claim(claimToken) {
    return http('/auth/claim', { method: 'POST', body: { claimToken } });
  },
};
