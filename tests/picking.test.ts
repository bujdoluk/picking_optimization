import request, { type Test } from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpWarehouseClient } from '../src/modules/warehouse/http-warehouse.client.js';
import { WarehouseLookupError, type WarehouseClient } from '../src/modules/warehouse/warehouse.types.js';
import { CONSTANTS } from '../src/shared/constants.js';
import { ErrorResponseSchema } from '../src/shared/errors.js';
import { createTestApp, position, silentLogger, StubWarehouseClient } from './helpers.js';

const origin = { x: 0, y: 0, z: 0 };

function optimize(warehouse: WarehouseClient, products: string[]): Test {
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

  it('ignores positions the warehouse returns for a different product', async () => {
    const warehouse = new StubWarehouseClient({
      'product-1': [position('product-2', 'wrong', origin)],
    });

    const res = await optimize(warehouse, ['product-1']).expect(422);

    expect(ErrorResponseSchema.parse(res.body).error.message).toBe('Some products cannot be picked: product-1: not found');
  });

  it('returns the distance rounded to 2 decimals', async () => {
    const warehouse = new StubWarehouseClient({
      'product-1': [position('product-1', 'a', { x: 1, y: 1, z: 0 })],
    });

    const res = await optimize(warehouse, ['product-1']).expect(200);

    expect(res.body).toStrictEqual({ distance: 1.41, pickingOrder: [{ productId: 'product-1', positionId: 'a' }] });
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

describe('HTTP warehouse client', () => {
  const rateLimited = (): Response => new Response('{"message":"Too Many Requests"}', {
    status: 429,
    headers: { 'retry-after': '0' },
  });
  const positions = (): Response => Response.json([position('product-1', 'a', { x: 3, y: 4, z: 0 })]);
  const httpWarehouse = (): HttpWarehouseClient => new HttpWarehouseClient({
    baseUrl: 'http://warehouse.test',
    apiKey: 'key',
    logger: silentLogger,
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retries a lookup the warehouse rate-limited with 429', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(rateLimited()).mockResolvedValueOnce(positions());
    vi.stubGlobal('fetch', fetchMock);

    const res = await optimize(httpWarehouse(), ['product-1']).expect(200);

    expect(res.body).toStrictEqual({ distance: 5, pickingOrder: [{ productId: 'product-1', positionId: 'a' }] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns 502 when the warehouse keeps responding with 429', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(rateLimited()));
    vi.stubGlobal('fetch', fetchMock);

    const res = await optimize(httpWarehouse(), ['product-1']).expect(502);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('WAREHOUSE_UNAVAILABLE');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('keeps at most WAREHOUSE_CONCURRENCY lookups in flight', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      const productId = decodeURIComponent(url.split('/').at(-2) ?? '');
      return Response.json([position(productId, `position-${productId}`, { x: 1, y: 0, z: 0 })]);
    }));
    const products = Array.from({ length: 30 }, (_, i) => `product-${String(i)}`);

    await optimize(httpWarehouse(), products).expect(200);

    expect(maxInFlight).toBe(CONSTANTS.WAREHOUSE_CONCURRENCY);
  });

  it('returns 502 when the warehouse responds with 404, e.g. because of a wrong WAREHOUSE_API_URL', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Not Found', { status: 404 })));

    const res = await optimize(httpWarehouse(), ['product-1']).expect(502);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('WAREHOUSE_UNAVAILABLE');
  });

  it('discards the body of an error response before retrying', async () => {
    let cancelled = 0;
    const errorBody = (): ReadableStream => new ReadableStream({
      cancel: () => {
        cancelled++;
      },
    });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(errorBody(), { status: 429, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(positions()));

    await optimize(httpWarehouse(), ['product-1']).expect(200);

    expect(cancelled).toBe(1);
  });

  it('returns 504 when the response body times out while it is being read', async () => {
    const slowBody = new ReadableStream({
      start: (controller) => {
        controller.error(new DOMException('The operation timed out', 'TimeoutError'));
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(slowBody, { status: 200 })));

    const res = await optimize(httpWarehouse(), ['product-1']).expect(504);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('WAREHOUSE_TIMEOUT');
  });

  it('returns 502 when the warehouse returns a coordinate beyond the limit', async () => {
    const farAway = position('product-1', 'a', { x: CONSTANTS.MAX_COORDINATE + 1, y: 0, z: 0 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([farAway])));

    const res = await optimize(httpWarehouse(), ['product-1']).expect(502);

    expect(ErrorResponseSchema.parse(res.body).error.code).toBe('WAREHOUSE_UNAVAILABLE');
  });
});
