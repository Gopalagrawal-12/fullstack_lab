import { sendOk } from '../utils/response.js';

export function createRaceController({ raceReadService }) {
  return {
    getById: async (req, res) => {
      const data = await raceReadService.getRaceById(req.params.id, req.user);
      return sendOk(res, data);
    },

    getReplay: async (req, res) => {
      const data = await raceReadService.getReplay(
        req.params.id,
        req.params.userId,
        req.user
      );
      return sendOk(res, data);
    },
  };
}
