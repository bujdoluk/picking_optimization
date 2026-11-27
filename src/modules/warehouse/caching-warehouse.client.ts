import type { PositionsCache } from './positions-cache.js';
import type { ProductPosition, WarehouseClient } from './warehouse.types.js';

export class CachingWarehouseClient implements WarehouseClient {
  private readonly inner: WarehouseClient;
  private readonly cache: PositionsCache | undefined;
  private readonly inFlight = new Map<string, Promise<readonly ProductPosition[]>>();

  constructor(inner: WarehouseClient, cache?: PositionsCache) {
    this.inner = inner;
    this.cache = cache;
  }

  async getProductPositions(productId: string): Promise<readonly ProductPosition[]> {
    const pending = this.inFlight.get(productId);
    if (pending) return pending;

    const lookup = this.lookup(productId).finally(() => this.inFlight.delete(productId));
    this.inFlight.set(productId, lookup);
    return lookup;
  }

  private async lookup(productId: string): Promise<readonly ProductPosition[]> {
    const cached = await this.cache?.get(productId);
    if (cached) return cached;

    const positions = await this.inner.getProductPositions(productId);
    await this.cache?.set(productId, positions);
    return positions;
  }
}
