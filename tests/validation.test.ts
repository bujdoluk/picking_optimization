import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { OptimizePickingResponseSchema } from '../src/modules/picking/picking.schemas.js';
import { CONSTANTS } from '../src/shared/constants.js';
import { ErrorResponseSchema } from '../src/shared/errors.js';
import { createTestApp, position, StubWarehouseClient } from './helpers.js';

const startingPosition = { x: 0, y: 0, z: 0 };
const productIds = (count: number): string[] => Array.from({ length: count }, (_, i) => `product-${String(i)}`);

function stubWithPositions(ids: readonly string[]): StubWarehouseClient {
  return new StubWarehouseClient(Object.fromEntries(ids.map((id, i) => [id, [position(id, `position-${String(i)}`, { x: i, y: 0, z: 0 })]])));
}

describe('request validation for POST /picking/optimize', () => {
  it.each([
    ['an empty product list', { products: [], startingPosition }],
    ['too many products', { products: productIds(CONSTANTS.MAX_PRODUCTS_PER_ORDER + 1), startingPosition }],
    ['an empty product ID', { products: [''], startingPosition }],
    ['a product ID of only spaces', { products: ['   '], startingPosition }],
    ['a too long product ID', { products: ['p'.repeat(CONSTANTS.MAX_PRODUCT_ID_LENGTH + 1)], startingPosition }],
    ['a product ID that is not a string', { products: [42], startingPosition }],
    ['products that are not a list', { products: 'product-1', startingPosition }],
    ['a missing product list', { startingPosition }],
    ['a missing starting position', { products: ['product-1'] }],
    ['a misspelled field', { products: ['product-1'], startPosition: startingPosition }],
    ['a missing coordinate', { products: ['product-1'], startingPosition: { x: 0, y: 0 } }],
    ['a coordinate given as text', { products: ['product-1'], startingPosition: { x: '5', y: 0, z: 0 } }],
    ['an unknown coordinate', { products: ['product-1'], startingPosition: { ...startingPosition, w: 1 } }],
    ['a coordinate beyond the limit', { products: ['product-1'], startingPosition: { x: 1e308, y: 0, z: 0 } }],
  ])('rejects %s with 400 and does not call the warehouse', async (_case, body) => {
    const warehouse = new StubWarehouseClient();

    const res = await request(createTestApp({ warehouse })).post('/picking/optimize').send(body).expect(400);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('VALIDATION_ERROR');
    expect(warehouse.calls).toStrictEqual([]);
  });

  it('rejects duplicate product IDs and names them', async () => {
    const res = await request(createTestApp())
      .post('/picking/optimize')
      .send({ products: ['product-1', 'product-2', 'product-1'], startingPosition })
      .expect(400);

    expect(JSON.stringify(ErrorResponseSchema.parse(res.body).error.details)).toContain('Duplicate product IDs: product-1');
  });

  it('accepts the maximum number of products', async () => {
    const ids = productIds(CONSTANTS.MAX_PRODUCTS_PER_ORDER);

    const res = await request(createTestApp({ warehouse: stubWithPositions(ids) }))
      .post('/picking/optimize')
      .send({ products: ids, startingPosition })
      .expect(200);

    expect(OptimizePickingResponseSchema.parse(res.body).pickingOrder).toHaveLength(ids.length);
  });

  it('accepts a product ID of the maximum length and trims surrounding spaces', async () => {
    const id = 'p'.repeat(CONSTANTS.MAX_PRODUCT_ID_LENGTH);
    const warehouse = stubWithPositions([id]);

    await request(createTestApp({ warehouse }))
      .post('/picking/optimize')
      .send({ products: [`  ${id}  `], startingPosition })
      .expect(200);

    expect(warehouse.calls).toStrictEqual([id]);
  });

  it('accepts negative and decimal coordinates', async () => {
    await request(createTestApp({ warehouse: stubWithPositions(['product-1']) }))
      .post('/picking/optimize')
      .send({ products: ['product-1'], startingPosition: { x: -2.5, y: 0.5, z: 100 } })
      .expect(200);
  });

  it('accepts coordinates at the limit and returns a finite distance', async () => {
    const limit = CONSTANTS.MAX_COORDINATE;

    const res = await request(createTestApp({ warehouse: stubWithPositions(['product-1']) }))
      .post('/picking/optimize')
      .send({ products: ['product-1'], startingPosition: { x: -limit, y: limit, z: -limit } })
      .expect(200);

    expect(Number.isFinite(OptimizePickingResponseSchema.parse(res.body).distance)).toBe(true);
  });

  it('rejects a body larger than the limit with 413 PAYLOAD_TOO_LARGE', async () => {
    const body = JSON.stringify({ products: ['x'.repeat(120_000)], startingPosition });

    const res = await request(createTestApp())
      .post('/picking/optimize')
      .set('content-type', 'application/json')
      .send(body)
      .expect(413);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
