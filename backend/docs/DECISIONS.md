# Decisions Log (`DECISIONS.md`)

- **D1–D22**: Implemented per specification (see `SPEC.md`).
- **P0-01 — Express 4 (`^4.21.2`) over Express 5**: Ensures full compatibility with `express-mongo-sanitize` (`req.query` mutability) and standard Express middleware ecosystems.
- **P0-02 — Optional `USE_MEMORY_DB` dev flag**: Allows local startup against `mongodb-memory-server` when no system `mongod` service is installed, while defaulting to `MONGO_URI` for real MongoDB deployments.
- **P0-03 — Client/Backend Alignment**: Both `QUOTES` (client UI) and `QUOTE` (spec model) are normalized cleanly in Zod text/mode schemas so the existing frontend connects seamlessly without breaking strict validation.
