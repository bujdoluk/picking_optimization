import { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { PickingService } from './modules/picking/picking.service.js';
import { CachingWarehouseClient } from './modules/warehouse/caching-warehouse.client.js';
import { HttpWarehouseClient } from './modules/warehouse/http-warehouse.client.js';
import { InMemoryPositionsCache, RedisPositionsCache, type PositionsCache } from './modules/warehouse/positions-cache.js';
import { CONSTANTS } from './shared/constants.js';
import { LOG_MESSAGES } from './shared/messages.js';

export interface Container {
  pickingService: PickingService;
  close(): Promise<void>;
}

export function createContainer(config: Env, logger: Logger): Container {
  const cache = createPositionsCache(config, logger);

  const warehouse = new CachingWarehouseClient(
    new HttpWarehouseClient({
      baseUrl: config.WAREHOUSE_API_URL,
      apiKey: config.WAREHOUSE_API_KEY,
      timeoutMs: CONSTANTS.WAREHOUSE_TIMEOUT_MS,
      maxRetries: CONSTANTS.WAREHOUSE_MAX_RETRIES,
      logger: logger.child({ component: 'warehouse-client' }),
    }),
    cache,
  );

  const pickingService = new PickingService({
    warehouse,
    concurrency: CONSTANTS.WAREHOUSE_CONCURRENCY,
    logger: logger.child({ component: 'picking' }),
  });

  return {
    pickingService,
    close: async () => {
      await cache?.close();
    },
  };
}

function createPositionsCache(config: Env, logger: Logger): PositionsCache | undefined {
  if (config.WAREHOUSE_CACHE_TTL_MS === 0) {
    logger.info(LOG_MESSAGES.cacheDisabled);
    return undefined;
  }

  if (config.REDIS_URL) {
    logger.info(LOG_MESSAGES.cacheRedis);
    const redis = new Redis(config.REDIS_URL, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: CONSTANTS.REDIS_MAX_RETRIES_PER_REQUEST,
      connectTimeout: CONSTANTS.REDIS_CONNECT_TIMEOUT_MS,
    });
    return new RedisPositionsCache({
      redis,
      ttlMs: config.WAREHOUSE_CACHE_TTL_MS,
      logger: logger.child({ component: 'positions-cache' }),
    });
  }

  logger.info(LOG_MESSAGES.cacheInMemory);
  return new InMemoryPositionsCache({
    ttlMs: config.WAREHOUSE_CACHE_TTL_MS,
    maxEntries: CONSTANTS.IN_MEMORY_CACHE_MAX_ENTRIES,
  });
}
