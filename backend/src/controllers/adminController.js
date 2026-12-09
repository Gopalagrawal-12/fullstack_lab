import { parsePagination, sendOk, sendPaginated } from '../utils/response.js';

export function createAdminController({ adminService }) {
  return {
    listTexts: async (req, res) => {
      const pg = parsePagination(req.query, ['createdAt'], 'createdAt');
      const { items, total } = await adminService.listTexts({
        status: req.query.status,
        mode: req.query.mode,
        pagination: pg,
      });
      return sendPaginated(res, { items, page: pg.page, limit: pg.limit, total });
    },

    createText: async (req, res) => {
      const created = await adminService.createText({
        userId: req.user.id,
        ...req.body,
      });
      return sendOk(res, created, 'Created', 201);
    },

    updateText: async (req, res) => {
      const updated = await adminService.updateText(req.params.id, req.body);
      return sendOk(res, updated);
    },

    listFlags: async (req, res) => {
      const pg = parsePagination(req.query, ['createdAt'], 'createdAt');
      const { items, total } = await adminService.listFlags({
        status: req.query.status,
        skip: pg.skip,
        limit: pg.limit,
      });
      return sendPaginated(res, { items, page: pg.page, limit: pg.limit, total });
    },

    getFlag: async (req, res) => {
      const flag = await adminService.getFlagDetail(req.params.id);
      return sendOk(res, flag);
    },

    resolveFlag: async (req, res) => {
      const result = await adminService.resolveFlag(req.params.id, {
        ...req.body,
        adminId: req.user.id,
      });
      return sendOk(res, result);
    },

    listUsers: async (req, res) => {
      const pg = parsePagination(req.query, ['createdAt'], 'createdAt');
      const { items, total } = await adminService.listUsers({
        search: req.query.search,
        skip: pg.skip,
        limit: pg.limit,
      });
      return sendPaginated(res, { items, page: pg.page, limit: pg.limit, total });
    },

    updateUser: async (req, res) => {
      let user = null;
      if (req.body.role !== undefined) {
        user = await adminService.setUserRole(req.params.id, req.body.role, req.user.id);
      }
      if (req.body.isBanned !== undefined || req.body.banned !== undefined || !user) {
        const isBanned = req.body.isBanned ?? req.body.banned ?? false;
        user = await adminService.setUserBan(
          req.params.id,
          Boolean(isBanned),
          req.user.id,
          req.body.reason
        );
      }
      return sendOk(res, user);
    },

    getRooms: async (_req, res) => {
      return sendOk(res, adminService.getLiveRooms());
    },

    getMetrics: async (_req, res) => {
      return sendOk(res, adminService.getMetrics());
    },
  };
}
