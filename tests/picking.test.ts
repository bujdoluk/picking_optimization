import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { WarehouseLookupError } from '../src/modules/warehouse/warehouse.types.js';
import { ErrorResponseSchema } from '../src/shared/errors.js';
import { createTestApp, position, StubWarehouseClient } from './helpers.js';

const origin = { x: 0, y: 0, z: 0 };

function optimize(warehouse: StubWarehouseClient, products: string[]) {
  return request(createTestApp({ warehouse }))
    .post('/picking/optimize')
    .send({ products, startingPosition: origin });
}

describe('POST /picking/optimize', () => {
  it('returns exactly distance and pickingOrder, visiting the nearest positions first', async () => {
    const warehouse = new StubWarehouseClient({
      'product-1': [position('product-1', 'far', { x: 30, y: 0, z: 0 }), position('product-1', 'near', { x: 10, y: 0, z: 0 })],
      'product-2': [position('product-2', 'mid', { x: 5, y: 0, z: 0 })],
    });

    const res = await optimize(warehouse, ['product-1', 'product-2']).expect(200);

    expect(res.body).toStrictEqual({
      distance: 10,
      pickingOrder: [
        { productId: 'product-2', positionId: 'mid' },
        { productId: 'product-1', positionId: 'near' },
      ],
    });
  });

  it('rejects the order with 422 when products are not found or out of stock', async () => {
    const warehouse = new StubWarehouseClient({
      'product-1': [position('product-1', 'a', origin)],
      'product-7': [position('product-7', 'b', origin, 0)],
    });

    const res = await optimize(warehouse, ['product-1', 'product-999', 'product-7']).expect(422);
    const { error } = ErrorResponseSchema.parse(res.body);

    expect(error.code).toBe('PRODUCTS_UNAVAILABLE');
    expect(error.message).toBe('Some products cannot be picked: product-999: not found; product-7: out of stock');
  });

  it('returns 502 when a lookup fails, even if other products are missing', async () => {
    const warehouse = new StubWarehouseClient({
      'product-1': new WarehouseLookupError('http', 'boom', { status: 500 }),
    });

    const res = await optimize(warehouse, ['product-1', 'product-999']).expect(502);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('WAREHOUSE_UNAVAILABLE');
  });

  it('returns 504 when every failed lookup timed out', async () => {
    const warehouse = new StubWarehouseClient({
      'product-1': new WarehouseLookupError('timeout', 'slow'),
      'product-2': [position('product-2', 'a', origin)],
    });

    const res = await optimize(warehouse, ['product-1', 'product-2']).expect(504);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('WAREHOUSE_TIMEOUT');
  });
});
