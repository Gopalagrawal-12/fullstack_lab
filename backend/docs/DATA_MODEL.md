# Data Model (`DATA_MODEL.md`)

- **users**: `username`, `usernameLower` (unique), `email` (unique lowercase), `passwordHash`, `role` (`RACER|ADMIN`), `isBanned`, `bannedReason`, `settings` (`theme`, `fontSize`, `soundEnabled`, `trackView`, `cameraMotion`, `paceNotes`, `calmMode`), `stats` (`races`, `avgWpm`, `bestWpm`, `avgAcc`).
- **refreshtokens**: `tokenHash` (unique), `userId`, `familyId`, `expiresAt` (TTL `expireAfterSeconds: 0`), `revokedAt`, `replacedBy`.
- **claimtokens**: `tokenHash` (unique), `raceId`, `guestId`, `guestName`, `resultId`, `expiresAt` (24h TTL), `claimedBy`, `claimedAt`.
- **texts**: `body`, `bodyHash` (unique), `mode` (`QUOTES|CODE|HINGLISH|NUMBERS`), `title`, `source`, `length`, `difficulty` (`EASY|MEDIUM|HARD`), `status` (`PENDING|ACTIVE|DISABLED`), `submittedBy`, `timesRaced`, `topRun { userId, username, netWpm, raceId, keystrokeId }`.
- **rooms**: `code` (unique), `type`, `hostId`, `mode`, `maxPlayers`, `status`, `currentRaceId`, `bannedUserIds`.
- **races**: `roomId`, `code`, `type`, `textId`, `mode`, `startAt`, `endedAt`, `vsGhost`, `trackProfileHash`, `trackProfile`, `participants[]`. Index `{ "participants.userId": 1, startAt: -1 }`.
- **results**: denormalized per human participant (`raceId+userId` unique), `netWpm`, `grossWpm`, `acc`, `timeMs`, `dnf`, `flagged`, `vsGhost`, `excludedReason`, `achievedDayIST`. Leaderboard indexes `{ mode: 1, flagged: 1, dnf: 1, createdAt: -1, netWpm: -1 }` and `{ userId: 1, createdAt: -1 }`.
- **keystrokes**: compact `[[code, tMs]]`, `checksum`, `perSecond`, `expiresAt` (TTL `expireAfterSeconds: 0`, `null` for PB/topRun/OPEN flag).
- **personalbests**: `{ userId, textId }` unique, `netWpm`, `raceId`, `keystrokeId`.
- **keystats**: `{ userId, key }` unique, `presses`, `errors` (`$inc` bulkWrite).
- **flags**: `{ raceId, userId }` unique, `reasons`, `scores`, `configSnapshot`, `status` (`OPEN|CONFIRMED|DISMISSED`), `reviewedBy`, `reviewedAt`, `note`.
