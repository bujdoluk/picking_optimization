import { z } from 'zod';
import { ERROR_MESSAGES } from '../shared/messages.js';

const booleanOrHops = z
  .string()
  .trim()
  .transform((value, ctx): boolean | number => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    const hops = Number(value);
    if (Number.isInteger(hops) && hops >= 0) return hops;
    ctx.addIssue({ code: 'custom', message: ERROR_MESSAGES.invalidTrustProxy });
    return z.NEVER;
  });

const corsOrigins = z
  .string()
  .trim()
  .min(1)
  .transform((value): '*' | string[] =>
    value === '*'
      ? '*'
      : value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: corsOrigins.default('*'),
  TRUST_PROXY: booleanOrHops.default(false),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),

  MAX_PRODUCTS_PER_ORDER: z.coerce.number().int().positive().default(100),

  WAREHOUSE_API_URL: z.url().default('https://api.gymbeam.io/case-study-picking-optimization'),
  WAREHOUSE_API_KEY: z.string().trim().min(1, ERROR_MESSAGES.warehouseApiKeyRequired),
  WAREHOUSE_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
  WAREHOUSE_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  WAREHOUSE_CONCURRENCY: z.coerce.number().int().positive().default(10),

  WAREHOUSE_CACHE_TTL_MS: z.coerce.number().int().min(0).default(60_000),
  WAREHOUSE_CACHE_MAX_ENTRIES: z.coerce.number().int().positive().default(10_000),
  REDIS_URL: z.preprocess((value) => (value === '' ? undefined : value), z.url().optional()),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(ERROR_MESSAGES.invalidEnvironment(z.prettifyError(result.error)));
  }
  return result.data;
}

export const env: Env = loadEnv();
