# Backend Contract & Compatibility Notes

The TypeRace backend lives in `/backend` (Express + Socket.io v4 + MongoDB/Mongoose under `/api/v1`).
All API paths, response unwrapping, socket event schemas, and compatibility adapters are isolated inside:
- `frontend/src/api/` (`http.js`, `errors.js`, `endpoints/*.js`)
- `frontend/src/realtime/` (`events.js`, `normalizers.js`, `socket.js`, `useRoomEvents.js`)
- `frontend/src/engine/` (`typingEngine.js`, `trackProfile.js`, `scoring.js`, `keyboardLayout.js`)

## Verified Contract Alignment
1. **Base API prefix**: `VITE_API_URL` points to `http://localhost:4000/api/v1` matching `backend/src/app.js`.
2. **Response envelope**: Both `frontend/src/api/http.js` and `backend/src/utils/response.js` use `{ success: true, data, message? }` and `{ success: false, error: { code, message, details? } }`.
3. **Room & Race socket events**: `room:state`, `race:countdown`, `race:start`, `race:track`, `race:progress`, `race:result`, `race:final`, `room:kicked`, `room:error`, `auth:expiring`, `server:shutdown` match 1:1 between `backend/src/realtime/` and `frontend/src/realtime/normalizers.js`.
4. **Practice start**: Client sends `{ textId, mode, ghost, stopOnError }` on `practice:start` (backend also accepts `ghostSource` as an alias for compatibility) and syncs `localStartPerf` + `trackProfile` when `race:start` arrives at `startAt - 250ms`.
5. **Admin moderation & user bans**: Backend `adminService.resolveFlag` accepts both `action` (`CONFIRM`/`DISMISS`) and `status` (`CONFIRMED`/`DISMISSED`) and both `ban`/`banUser`; `adminController.updateUser` accepts both `isBanned` and `banned`.
6. **TrackProfile & Replay Breakdown (A1–A3 / D21–D22)**: `backend/tests/vectors/{engine,trackProfile}.json` are synced directly into `frontend/tests/vectors/` via `npm run sync:vectors` in `frontend/`.
