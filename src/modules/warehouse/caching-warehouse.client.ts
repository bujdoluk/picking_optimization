import { LRUCache } from 'lru-cache';
import type { ProductPosition, WarehouseClient } from './warehouse.types.js';

export class CachingWarehouseClient implements WarehouseClient {
  private readonly inner: WarehouseClient;
  private readonly cache: LRUCache<string, readonly ProductPosition[]> | undefined;
  private readonly inFlight = new Map<string, Promise<readonly ProductPosition[]>>();

  constructor(inner: WarehouseClient, options: { ttlMs: number; maxEntries: number }) {
    this.inner = inner;
    this.cache = options.ttlMs > 0 ? new LRUCache({ max: options.maxEntries, ttl: options.ttlMs }) : undefined;
  }

  async getProductPositions(productId: string): Promise<readonly ProductPosition[]> {
    const pending = this.inFlight.get(productId);
    if (pending) return pending;

    const lookup = this.lookup(productId).finally(() => this.inFlight.delete(productId));
    this.inFlight.set(productId, lookup);
    return lookup;
  }

  private async lookup(productId: string): Promise<readonly ProductPosition[]> {
    const cached = this.cache?.get(productId);
    if (cached) return cached;

    const positions = await this.inner.getProductPositions(productId);
    this.cache?.set(productId, positions);
    return positions;
  }
}
