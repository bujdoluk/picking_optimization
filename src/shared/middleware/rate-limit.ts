import { rateLimit } from 'express-rate-limit';
import type { Env } from '../../config/env.js';
import { AppError } from '../errors.js';

export function createRateLimiter(config: Pick<Env, 'RATE_LIMIT_WINDOW_MS' | 'RATE_LIMIT_MAX'>) {
  return rateLimit({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    limit: config.RATE_LIMIT_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Route through the central error handler so 429s share the standard error shape.
    handler: (_req, _res, next, options) => {
      next(new AppError(options.statusCode, 'TOO_MANY_REQUESTS', 'Too many requests, please try again later'));
    },
  });
}
