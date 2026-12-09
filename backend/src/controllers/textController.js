import { parsePagination, sendOk, sendPaginated } from '../utils/response.js';

export function createTextController({ textService }) {
  return {
    list: async (req, res) => {
      const pg = parsePagination(req.query, ['createdAt', 'length', 'timesRaced'], 'createdAt');
      const { items, total } = await textService.listPublicMetadata({
        mode: req.query.mode,
        difficulty: req.query.difficulty,
        search: req.query.search,
        pagination: pg,
      });
      return sendPaginated(res, { items, page: pg.page, limit: pg.limit, total });
    },

    submit: async (req, res) => {
      const item = await textService.submit({
        userId: req.user.id,
        ...req.body,
      });
      return sendOk(res, item, 'Submitted', 201);
    },

    mine: async (req, res) => {
      const items = await textService.listMine(req.user.id);
      return sendOk(res, { items });
    },
  };
}
