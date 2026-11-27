import { z } from 'zod';
import { ERROR_MESSAGES } from '../shared/messages.js';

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

  WAREHOUSE_API_URL: z.url().default('https://api.gymbeam.io/case-study-picking-optimization'),
  WAREHOUSE_API_KEY: z.string().trim().min(1, ERROR_MESSAGES.warehouseApiKeyRequired),

  WAREHOUSE_CACHE_TTL_MS: z.coerce.number().int().min(0).default(60_000),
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
