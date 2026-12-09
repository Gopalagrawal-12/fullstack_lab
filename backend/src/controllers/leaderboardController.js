import { parsePagination, sendOk, sendPaginated } from '../utils/response.js';

export function createLeaderboardController({ leaderboardService, roomManager }) {
  return {
    list: async (req, res) => {
      const pg = parsePagination(req.query, ['netWpm'], 'netWpm');
      const { items, total } = await leaderboardService.getPage({
        period: req.query.period,
        mode: req.query.mode,
        page: pg.page,
        limit: Math.min(pg.limit, 100),
      });
      return sendPaginated(res, { items, page: pg.page, limit: pg.limit, total });
    },

    me: async (req, res) => {
      const data = await leaderboardService.getMyRank({
        userId: req.user.id,
        period: req.query.period,
        mode: req.query.mode,
      });
      return sendOk(res, data);
    },

    homeSummary: async (req, res) => {
      const data = await leaderboardService.getHomeSummary({
        mode: req.query.mode,
        roomManager,
      });
      return sendOk(res, data);
    },
  };
}
