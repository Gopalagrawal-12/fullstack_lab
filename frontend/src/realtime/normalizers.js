import { z } from 'zod';

const trackSegmentSchema = z.object({
  i: z.number(),
  type: z.enum(['STRAIGHT', 'KINK', 'CORNER', 'HAIRPIN']),
  from: z.number(),
  to: z.number(),
  difficulty: z.number(),
  dir: z.enum(['L', 'R']).nullable().optional(),
});

export const trackProfileSchema = z
  .object({
    version: z.number().default(1),
    hash: z.string().optional(),
    totalChars: z.number(),
    segments: z.array(trackSegmentSchema),
  })
  .optional();

const participantSchema = z.object({
  userId: z.string(),
  username: z.string(),
  role: z.string().optional(),
  isHost: z.boolean().optional(),
  isGhost: z.boolean().optional(),
  connected: z.boolean().optional().default(true),
  disconnectedAt: z.number().nullable().optional(),
  pos: z.number().optional().default(0),
  wpm: z.number().optional().default(0),
  finished: z.boolean().optional().default(false),
  rank: z.number().nullable().optional(),
  lastAcceptedSeq: z.number().nullable().optional(),
});

const roomStateSchema = z.object({
  roomId: z.string().optional(),
  code: z.string(),
  status: z.enum(['WAITING', 'COUNTDOWN', 'RUNNING', 'FINISHED']),
  mode: z.enum(['QUOTES', 'CODE', 'HINGLISH', 'NUMBERS']).default('QUOTES'),
  difficulty: z.enum(['ANY', 'EASY', 'MEDIUM', 'HARD']).optional().default('ANY'),
  isPrivate: z.boolean().optional().default(false),
  maxPlayers: z.number().optional().default(8),
  hostId: z.string().nullable().optional(),
  raceId: z.string().nullable().optional(),
  matchmakingEndsAt: z.number().nullable().optional(),
  nextRaceAt: z.number().nullable().optional(),
  startAt: z.number().nullable().optional(),
  totalChars: z.number().nullable().optional(),
  participants: z.array(participantSchema).default([]),
  spectators: z.array(z.object({ userId: z.string(), username: z.string() })).optional().default([]),
});

const countdownSchema = z.object({
  raceId: z.string().optional(),
  startAt: z.number(),
});

const raceStartSchema = z.object({
  raceId: z.string(),
  text: z.string(),
  mode: z.enum(['QUOTES', 'CODE', 'HINGLISH', 'NUMBERS']).optional().default('QUOTES'),
  startAt: z.number(),
  stopOnError: z.boolean().optional().default(true),
  trackProfile: trackProfileSchema,
  ghost: z
    .object({
      userId: z.string().optional(),
      username: z.string().optional(),
      timeline: z.array(z.object({ t: z.number(), pos: z.number() })).optional(),
    })
    .nullable()
    .optional(),
});

const raceTrackSchema = z.object({
  raceId: z.string(),
  trackProfile: trackProfileSchema,
  startAt: z.number(),
});

const raceProgressSchema = z.object({
  raceId: z.string().optional(),
  racers: z
    .array(
      z.object({
        userId: z.string(),
        pos: z.number(),
        wpm: z.number().optional().default(0),
        finished: z.boolean().optional(),
        connected: z.boolean().optional(),
      })
    )
    .default([]),
});

const breakdownSchema = z
  .object({
    grossWpm: z.number(),
    netWpm: z.number(),
    typedChars: z.number(),
    totalKeystrokes: z.number(),
    correctKeystrokes: z.number(),
    errorKeystrokes: z.number(),
    uncorrectedErrors: z.number(),
    backspaces: z.number(),
    finishT: z.number().nullable().optional(),
    firstKeyMs: z.number().nullable().optional(),
    intervalMeanMs: z.number().optional(),
    intervalStdMs: z.number().optional(),
    peakWindowWpm: z.number().optional(),
    perSecond: z.array(z.number()).optional().default([]),
    keyStats: z.record(z.object({ presses: z.number(), errors: z.number() })).optional(),
  })
  .optional();

const raceResultSchema = z.object({
  raceId: z.string(),
  netWpm: z.number(),
  grossWpm: z.number().optional(),
  acc: z.number(),
  timeMs: z.number(),
  rank: z.number().optional(),
  verified: z.boolean().optional().default(true),
  flagged: z.boolean().optional().default(false),
  reasons: z.array(z.string()).optional().default([]),
  isPersonalBest: z.boolean().optional().default(false),
  claimToken: z.string().nullable().optional(),
  breakdown: breakdownSchema,
});

const raceFinalSchema = z.object({
  raceId: z.string(),
  results: z
    .array(
      z.object({
        userId: z.string(),
        username: z.string(),
        rank: z.number(),
        netWpm: z.number(),
        acc: z.number(),
        timeMs: z.number().nullable(),
        gapMs: z.number().nullable().optional(),
        dnf: z.boolean().optional().default(false),
        verified: z.boolean().optional().default(true),
        flagged: z.boolean().optional().default(false),
        isGhost: z.boolean().optional().default(false),
      })
    )
    .default([]),
  nextRaceAt: z.number().nullable().optional(),
});

const roomErrorSchema = z.object({
  code: z.string().default('UNKNOWN'),
  message: z.string().optional(),
});

export const normalizers = {
  roomState: (raw) => roomStateSchema.safeParse(raw),
  countdown: (raw) => countdownSchema.safeParse(raw),
  raceStart: (raw) => raceStartSchema.safeParse(raw),
  raceTrack: (raw) => raceTrackSchema.safeParse(raw),
  raceProgress: (raw) => raceProgressSchema.safeParse(raw),
  raceResult: (raw) => raceResultSchema.safeParse(raw),
  raceFinal: (raw) => raceFinalSchema.safeParse(raw),
  roomError: (raw) => roomErrorSchema.safeParse(raw),
};
