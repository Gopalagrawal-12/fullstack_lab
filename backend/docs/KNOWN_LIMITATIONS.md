# Known Limitations (`KNOWN_LIMITATIONS.md`)

1. **In-memory `RoomStore`**: Single-process `RoomStoreMemory` implements the `RoomStore` interface (`get`, `set`, `delete`, `listByMode`, etc.); horizontal multi-node scaling requires swapping in a Redis adapter implementing the same interface.
2. **Local MongoDB binary**: Standalone `mongod` transactions require a replica set (`rs.initiate()`); the persistence layer automatically uses transactions when supported and falls back to ordered idempotent upserts keyed by `raceId` on standalone instances.
3. **Artillery loadtest**: `loadtest/race.yml` documents the Artillery scenario while `loadtest/bot.js` executes the 50-racer / 7-room Socket.io load benchmark directly in Node without external native Artillery build requirements.
