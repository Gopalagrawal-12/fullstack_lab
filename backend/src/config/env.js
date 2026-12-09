import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGO_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/typerace'),
  CLIENT_URL: z.string().min(1).default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 chars')
    .default('dev_access_secret_change_me_at_least_32_chars_long'),
  JWT_CLAIM_SECRET: z
    .string()
    .min(16, 'JWT_CLAIM_SECRET must be at least 16 chars')
    .default('dev_claim_secret_change_me_at_least_32_chars_long'),
  ACCESS_TOKEN_TTL_SEC: z.coerce.number().int().positive().default(900),
  GUEST_TOKEN_TTL_SEC: z.coerce.number().int().positive().default(7200),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(14),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  USE_MEMORY_DB: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
});

/**
 * Parse and validate process environment variables. Fails fast on invalid boot config.
 * @param {Record<string, string | undefined>} [raw]
 */
export function loadEnv(raw = process.env) {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    if (env.JWT_ACCESS_SECRET.startsWith('dev_') || env.JWT_CLAIM_SECRET.startsWith('dev_')) {
      throw new Error('Production boot blocked: default dev JWT secrets must be replaced.');
    }
  }
  return {
    ...env,
    allowedOrigins: env.CLIENT_URL.split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  };
}

export const env = loadEnv();
