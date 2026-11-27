import type { Redis } from 'ioredis';
import { LRUCache } from 'lru-cache';
import type { Logger } from 'pino';
import { CONSTANTS } from '../../shared/constants.js';
import { LOG_MESSAGES } from '../../shared/messages.js';
import { ProductPositionsSchema, type ProductPosition } from './warehouse.types.js';

export interface PositionsCache {
  get(productId: string): Promise<readonly ProductPosition[] | undefined>;
  set(productId: string, positions: readonly ProductPosition[]): Promise<void>;
  close(): Promise<void>;
}

export class InMemoryPositionsCache implements PositionsCache {
  private readonly cache: LRUCache<string, readonly ProductPosition[]>;

  constructor(options: { ttlMs: number; maxEntries: number }) {
    this.cache = new LRUCache({ max: options.maxEntries, ttl: options.ttlMs });
  }

  get(productId: string): Promise<readonly ProductPosition[] | undefined> {
    return Promise.resolve(this.cache.get(productId));
  }

  set(productId: string, positions: readonly ProductPosition[]): Promise<void> {
    this.cache.set(productId, positions);
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.cache.clear();
    return Promise.resolve();
  }
}

export class RedisPositionsCache implements PositionsCache {
  private readonly redis: Redis;
  private readonly ttlMs: number;
  private readonly logger: Logger;
  private degraded = false;

  constructor(options: { redis: Redis; ttlMs: number; logger: Logger }) {
    this.redis = options.redis;
    this.ttlMs = options.ttlMs;
    this.logger = options.logger;

    this.redis.on('error', (err: Error) => {
      if (!this.degraded) {
        this.degraded = true;
        this.logger.warn({ err: err.message }, LOG_MESSAGES.redisUnavailable);
      }
    });
    this.redis.on('ready', () => {
      if (this.degraded) this.logger.info(LOG_MESSAGES.redisRestored);
      this.degraded = false;
    });
  }

  async get(productId: string): Promise<readonly ProductPosition[] | undefined> {
    try {
      const raw = await this.redis.get(CONSTANTS.REDIS_KEY_PREFIX + productId);
      if (raw === null) return undefined;
      const parsed = ProductPositionsSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : undefined;
    } catch (err) {
      this.logger.debug({ err, productId }, LOG_MESSAGES.redisReadFailed);
      return undefined;
    }
  }

  async set(productId: string, positions: readonly ProductPosition[]): Promise<void> {
    try {
      await this.redis.set(CONSTANTS.REDIS_KEY_PREFIX + productId, JSON.stringify(positions), 'PX', this.ttlMs);
    } catch (err) {
      this.logger.debug({ err, productId }, LOG_MESSAGES.redisWriteFailed);
    }
  }

  async close(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }
}
