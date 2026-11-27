import { z } from 'zod';
import { CONSTANTS } from '../../shared/constants.js';

const CoordinateSchema = z.number().min(-CONSTANTS.MAX_COORDINATE).max(CONSTANTS.MAX_COORDINATE);

export const ProductPositionSchema = z.object({
  positionId: z.string().min(1),
  productId: z.string().min(1),
  x: CoordinateSchema,
  y: CoordinateSchema,
  z: CoordinateSchema,
  quantity: z.number().int().min(0),
});

export const ProductPositionsSchema = z.array(ProductPositionSchema);

export type ProductPosition = z.infer<typeof ProductPositionSchema>;

export interface WarehouseClient {
  getProductPositions(productId: string): Promise<readonly ProductPosition[]>;
}

export type WarehouseLookupFailure = 'timeout' | 'network' | 'http' | 'invalid_response';

export class WarehouseLookupError extends Error {
  readonly kind: WarehouseLookupFailure;
  readonly status: number | undefined;
  readonly retryAfterMs: number | undefined;

  constructor(
    kind: WarehouseLookupFailure,
    message: string,
    options?: { status?: number; retryAfterMs?: number | undefined; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'WarehouseLookupError';
    this.kind = kind;
    this.status = options?.status;
    this.retryAfterMs = options?.retryAfterMs;
  }

  get retryable(): boolean {
    if (this.kind === 'network') return true;
    if (this.kind !== 'http' || this.status === undefined) return false;
    return this.status === CONSTANTS.HTTP_STATUS_TOO_MANY_REQUESTS
      || this.status >= CONSTANTS.HTTP_STATUS_INTERNAL_SERVER_ERROR;
  }
}
