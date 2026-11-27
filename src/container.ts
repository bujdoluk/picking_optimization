import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { PickingService } from './modules/picking/picking.service.js';
import { CachingWarehouseClient } from './modules/warehouse/caching-warehouse.client.js';
import { HttpWarehouseClient } from './modules/warehouse/http-warehouse.client.js';
import { CONSTANTS } from './shared/constants.js';
import { LOG_MESSAGES } from './shared/messages.js';

export interface Container {
  pickingService: PickingService;
}

export function createContainer(config: Env, logger: Logger): Container {
  logger.info(config.WAREHOUSE_CACHE_TTL_MS === 0 ? LOG_MESSAGES.cacheDisabled : LOG_MESSAGES.cacheInMemory);

  const warehouse = new CachingWarehouseClient(
    new HttpWarehouseClient({
      baseUrl: config.WAREHOUSE_API_URL,
      apiKey: config.WAREHOUSE_API_KEY,
      timeoutMs: CONSTANTS.WAREHOUSE_TIMEOUT_MS,
      maxRetries: CONSTANTS.WAREHOUSE_MAX_RETRIES,
      logger: logger.child({ component: 'warehouse-client' }),
    }),
    { ttlMs: config.WAREHOUSE_CACHE_TTL_MS, maxEntries: CONSTANTS.IN_MEMORY_CACHE_MAX_ENTRIES },
  );

  const pickingService = new PickingService({
    warehouse,
    concurrency: CONSTANTS.WAREHOUSE_CONCURRENCY,
    logger: logger.child({ component: 'picking' }),
  });

  return { pickingService };
}
