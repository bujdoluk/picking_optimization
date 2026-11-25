import { pino, type Logger } from 'pino';
import { env, type Env } from '../config/env.js';

export function createLogger(config: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL'>): Logger {
  const level = config.NODE_ENV === 'test' ? 'silent' : config.LOG_LEVEL;

  // Human-readable output for local development only; production emits raw JSON lines
  // for log collectors. pino-pretty is a devDependency and is never loaded in production.
  if (config.NODE_ENV === 'development') {
    return pino({
      level,
      transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l' } },
    });
  }

  return pino({
    level,
    base: { service: 'picking-optimization' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: ['req.headers.authorization', 'req.headers.cookie'],
  });
}

export const logger = createLogger(env);
