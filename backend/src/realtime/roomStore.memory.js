/**
 * In-memory RoomStore implementing the standard RoomStore interface:
 *   get, set, delete, list, listByMode, findPublicWaiting, count, clear
 * Designed so a Redis adapter can replace this module without touching callers.
 */
export function createRoomStoreMemory() {
  /** @type {Map<string, any>} */
  const rooms = new Map();

  return {
    get(code) {
      return rooms.get(String(code).toUpperCase()) || null;
    },

    set(code, room) {
      rooms.set(String(code).toUpperCase(), room);
      return room;
    },

    delete(code) {
      return rooms.delete(String(code).toUpperCase());
    },

    list() {
      return Array.from(rooms.values());
    },

    listByMode(mode) {
      return Array.from(rooms.values()).filter((r) => r.mode === mode);
    },

    /**
     * Find a WAITING public room for `(mode, difficulty)` with available capacity.
     */
    findPublicWaiting(mode, difficulty = 'ANY') {
      const targetDiff = String(difficulty || 'ANY').toUpperCase();
      for (const room of rooms.values()) {
        if (
          room.type === 'PUBLIC' &&
          room.mode === mode &&
          (room.difficulty || 'ANY') === targetDiff &&
          room.status === 'WAITING' &&
          room.participants.length < room.maxPlayers
        ) {
          return room;
        }
      }
      return null;
    },

    count() {
      return rooms.size;
    },

    clear() {
      rooms.clear();
    },
  };
}
