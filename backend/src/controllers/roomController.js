import { serializeRoomState } from '../realtime/roomManager.js';
import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../utils/errorCodes.js';
import { sendOk } from '../utils/response.js';

export function createRoomController({ roomManager }) {
  return {
    create: async (req, res) => {
      const room = await roomManager.createPrivateRoom({
        hostId: req.user.id,
        mode: req.body.mode,
        difficulty: req.body.difficulty,
        maxPlayers: req.body.maxPlayers,
      });
      return sendOk(
        res,
        {
          code: room.code,
          inviteUrlPath: `/race/${room.code}`,
          room: serializeRoomState(room),
        },
        'Private room created',
        201
      );
    },

    getByCode: async (req, res) => {
      const room = roomManager.getRoom(req.params.code);
      if (!room) {
        throw new AppError({
          code: ERROR_CODES.ROOM_NOT_FOUND,
          httpStatus: 404,
          message: 'Room not found.',
        });
      }
      return sendOk(res, serializeRoomState(room));
    },
  };
}
