import type { Logger } from 'pino';
import { CONSTANTS } from '../../shared/constants.js';
import { AppError } from '../../shared/errors.js';
import { API_MESSAGES, LOG_MESSAGES } from '../../shared/messages.js';
import { WarehouseLookupError, type ProductPosition, type WarehouseClient } from '../warehouse/warehouse.types.js';
import type { OptimizePickingRequest, OptimizePickingResponse } from './picking.schemas.js';
import { optimizePickingRoute, type PickTask } from './optimizer/index.js';

export interface PickingServiceOptions {
  warehouse: WarehouseClient;
  logger: Logger;
}

type Lookup =
  | { productId: string; ok: true; positions: readonly ProductPosition[] }
  | { productId: string; ok: false; error: unknown };

export class PickingService {
  private readonly options: PickingServiceOptions;

  constructor(options: PickingServiceOptions) {
    this.options = options;
  }

  async optimize(order: OptimizePickingRequest): Promise<OptimizePickingResponse> {
    const lookups = await this.lookupPositions(order.products);
    const tasks = toPickTasks(lookups);
    const route = optimizePickingRoute(order.startingPosition, tasks);

    this.options.logger.info(
      {
        products: order.products.length,
        strategy: route.strategy,
        distance: route.distance,
      },
      LOG_MESSAGES.routeOptimized,
    );

    return {
      distance: Number(route.distance.toFixed(CONSTANTS.DISTANCE_DECIMALS)),
      pickingOrder: route.stops,
    };
  }

  private lookupPositions(productIds: readonly string[]): Promise<Lookup[]> {
    return Promise.all(productIds.map(async (productId): Promise<Lookup> => {
      try {
        return { productId, ok: true, positions: await this.options.warehouse.getProductPositions(productId) };
      } catch (error) {
        this.options.logger.warn({ productId, err: error }, LOG_MESSAGES.warehouseLookupFailed);
        return { productId, ok: false, error };
      }
    }));
  }
}

function toPickTasks(lookups: readonly Lookup[]): PickTask[] {
  const failures: unknown[] = [];
  const problems: string[] = [];
  const tasks: PickTask[] = [];

  for (const lookup of lookups) {
    const { productId } = lookup;
    if (!lookup.ok) {
      failures.push(lookup.error);
      continue;
    }
    const ownPositions = lookup.positions.filter((position) => position.productId === productId);
    const inStock = ownPositions.filter((position) => position.quantity > 0);
    if (ownPositions.length === 0) problems.push(API_MESSAGES.productNotFound(productId));
    else if (inStock.length === 0) problems.push(API_MESSAGES.productOutOfStock(productId));
    else tasks.push({ productId, locations: inStock });
  }

  if (failures.length > 0) {
    throw failures.every(isTimeout)
      ? new AppError(
          CONSTANTS.HTTP_STATUS_GATEWAY_TIMEOUT,
          CONSTANTS.ERROR_CODE_WAREHOUSE_TIMEOUT,
          API_MESSAGES.warehouseTimeout,
        )
      : new AppError(
          CONSTANTS.HTTP_STATUS_BAD_GATEWAY,
          CONSTANTS.ERROR_CODE_WAREHOUSE_UNAVAILABLE,
          API_MESSAGES.warehouseUnavailable,
        );
  }
  if (problems.length > 0) {
    throw new AppError(
      CONSTANTS.HTTP_STATUS_UNPROCESSABLE_CONTENT,
      CONSTANTS.ERROR_CODE_PRODUCTS_UNAVAILABLE,
      API_MESSAGES.productsUnavailable(problems),
    );
  }
  return tasks;
}

function isTimeout(error: unknown): boolean {
  return error instanceof WarehouseLookupError && error.kind === 'timeout';
}
