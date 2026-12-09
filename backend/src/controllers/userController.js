import { parsePagination, sendOk, sendPaginated } from '../utils/response.js';

export function createUserController({ userService }) {
  return {
    getStats: async (req, res) => {
      const data = await userService.getStatsByUsername(req.params.username);
      return sendOk(res, data);
    },

    getRaces: async (req, res) => {
      const pg = parsePagination(req.query, ['createdAt', 'netWpm', 'acc'], 'createdAt');
      const { items, total } = await userService.getRacesByUsername(req.params.username, pg);
      return sendPaginated(res, { items, page: pg.page, limit: pg.limit, total });
    },

    getWeakKeys: async (req, res) => {
      const data = await userService.getWeakKeys(req.user.id);
      return sendOk(res, data);
    },

    getPersonalBests: async (req, res) => {
      const data = await userService.getPersonalBests(req.user.id);
      return sendOk(res, data);
    },

    updateSettings: async (req, res) => {
      const settings = await userService.updateSettings(req.user.id, req.body);
      return sendOk(res, settings);
    },
  };
}
