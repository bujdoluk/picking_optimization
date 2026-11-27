import type { Logger } from 'pino';
import type { Env } from './config/env.js';
import { PickingService } from './modules/picking/picking.service.js';
import { CachingWarehouseClient } from './modules/warehouse/caching-warehouse.client.js';
import { HttpWarehouseClient } from './modules/warehouse/http-warehouse.client.js';
import { LOG_MESSAGES } from './shared/messages.js';

export function createPickingService(config: Env, logger: Logger): PickingService {
  logger.info(config.WAREHOUSE_CACHE_TTL_MS === 0 ? LOG_MESSAGES.cacheDisabled : LOG_MESSAGES.cacheInMemory);

  const warehouse = new CachingWarehouseClient(
    new HttpWarehouseClient({
      baseUrl: config.WAREHOUSE_API_URL,
      apiKey: config.WAREHOUSE_API_KEY,
      logger: logger.child({ component: 'warehouse-client' }),
    }),
    config.WAREHOUSE_CACHE_TTL_MS,
  );

  return new PickingService({ warehouse, logger: logger.child({ component: 'picking' }) });
}
