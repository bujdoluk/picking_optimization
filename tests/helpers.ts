import { pino } from 'pino';
import { createApp } from '../src/app.js';
import { env, type Env } from '../src/config/env.js';
import { PickingService } from '../src/modules/picking/picking.service.js';
import type { ProductPosition, WarehouseClient } from '../src/modules/warehouse/warehouse.types.js';
import { CONSTANTS } from '../src/shared/constants.js';

export const silentLogger = pino({ level: 'silent' });

type StubEntry = readonly ProductPosition[] | Error;

export class StubWarehouseClient implements WarehouseClient {
  readonly calls: string[] = [];
  private readonly data: Map<string, StubEntry>;

  constructor(data: Record<string, StubEntry> = {}) {
    this.data = new Map(Object.entries(data));
  }

  getProductPositions(productId: string): Promise<readonly ProductPosition[]> {
    this.calls.push(productId);
    const entry = this.data.get(productId) ?? [];
    return entry instanceof Error ? Promise.reject(entry) : Promise.resolve(entry);
  }
}

export const position = (
  productId: string,
  positionId: string,
  coords: { x: number; y: number; z: number },
  quantity = 5,
): ProductPosition => ({ productId, positionId, ...coords, quantity });

export function createTestApp(options: { warehouse?: WarehouseClient; config?: Partial<Env> } = {}) {
  const config: Env = { ...env, ...options.config };
  const pickingService = new PickingService({
    warehouse: options.warehouse ?? new StubWarehouseClient(),
    concurrency: CONSTANTS.WAREHOUSE_CONCURRENCY,
    logger: silentLogger,
  });
  return createApp({ pickingService, config, logger: silentLogger });
}
