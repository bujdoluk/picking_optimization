import { describe, expect, it } from 'vitest';
import { solveExact } from '../src/modules/picking/optimizer/exact-solver.js';
import { WarehouseGraph } from '../src/modules/picking/optimizer/graph.js';
import { solveHeuristic } from '../src/modules/picking/optimizer/heuristic-solver.js';
import { optimizePickingRoute, type PickTask } from '../src/modules/picking/optimizer/index.js';
import { CONSTANTS } from '../src/shared/constants.js';

interface Point { x: number; y: number; z: number }

const origin: Point = { x: 0, y: 0, z: 0 };
const onFloor = (x: number, y = 0, z = 0): Point => ({ x, y, z });

function task(productId: string, ...points: Point[]): PickTask {
  return { productId, locations: points.map((point, i) => ({ positionId: `${productId}-${String(i)}`, ...point })) };
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function randomTasks(random: () => number, productCount: number, maxLocations: number): PickTask[] {
  return Array.from({ length: productCount }, (_, product) => task(
    `product-${String(product)}`,
    ...Array.from({ length: 1 + Math.floor(random() * maxLocations) }, () => ({
      x: Math.round(random() * 90),
      y: Math.round(random() * 12),
      z: [0, 100, 200][Math.floor(random() * 3)] ?? 0,
    })),
  ));
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function bruteForceShortest(start: Point, tasks: readonly PickTask[]): number {
  let best = Infinity;
  const picked = new Array<boolean>(tasks.length).fill(false);
  const walk = (from: Point, count: number, length: number): void => {
    if (length >= best) return;
    if (count === tasks.length) {
      best = length;
      return;
    }
    tasks.forEach((current, i) => {
      if (picked[i]) return;
      picked[i] = true;
      for (const location of current.locations) walk(location, count + 1, length + distance(from, location));
      picked[i] = false;
    });
  };
  walk(start, 0, 0);
  return best;
}

function expectValidRoute(graph: WarehouseGraph, route: readonly number[], tasks: readonly PickTask[]): void {
  const products = route.map((candidate) => graph.productIdOf(candidate));
  expect(new Set(products).size).toBe(tasks.length);
  expect(route).toHaveLength(tasks.length);
  for (const candidate of route) {
    const owner = tasks.find((current) => current.productId === graph.productIdOf(candidate));
    expect(owner?.locations).toContain(graph.locationOf(candidate));
  }
}

function walkedDistance(start: Point, tasks: readonly PickTask[], stops: readonly { positionId: string }[]): number {
  const locations = new Map(
    tasks.flatMap((current) => current.locations.map((location) => [location.positionId, location])),
  );
  let length = 0;
  let previous = start;
  for (const stop of stops) {
    const location = locations.get(stop.positionId);
    if (!location) throw new Error(`Unknown position ${stop.positionId}`);
    length += distance(previous, location);
    previous = location;
  }
  return length;
}

describe('optimizePickingRoute', () => {
  it('returns an empty route for an empty order', () => {
    expect(optimizePickingRoute(origin, [])).toStrictEqual({ distance: 0, stops: [], strategy: 'exact' });
  });

  it('picks a single product from its closest location', () => {
    const route = optimizePickingRoute(origin, [task('product-1', onFloor(30), onFloor(10), onFloor(0, 0, 100))]);

    expect(route.distance).toBe(10);
    expect(route.stops).toStrictEqual([{ productId: 'product-1', positionId: 'product-1-1' }]);
  });

  it('finds a shorter route than always walking to the nearest product', () => {
    const tasks = [task('a', onFloor(1)), task('b', onFloor(-2)), task('c', onFloor(5))];

    const route = optimizePickingRoute(origin, tasks);

    expect(route.distance).toBe(9);
    expect(route.stops.map((stop) => stop.productId)).toStrictEqual(['b', 'a', 'c']);
  });

  it('chooses a farther location of one product when it shortens the whole route', () => {
    const tasks = [task('a', onFloor(10), onFloor(0, 0, 100)), task('b', onFloor(1, 0, 100))];

    const route = optimizePickingRoute(origin, tasks);

    expect(route.distance).toBe(101);
    expect(route.stops).toStrictEqual([
      { productId: 'a', positionId: 'a-1' },
      { productId: 'b', positionId: 'b-0' },
    ]);
  });

  it('counts a shared position only once', () => {
    const route = optimizePickingRoute(origin, [task('a', onFloor(3, 4)), task('b', onFloor(3, 4))]);

    expect(route.distance).toBe(5);
  });

  it('includes the floor height in the distance', () => {
    const route = optimizePickingRoute(origin, [task('a', onFloor(0, 0, 100))]);

    expect(route.distance).toBe(100);
  });

  it('rejects a product without any location', () => {
    expect(() => optimizePickingRoute(origin, [task('a', onFloor(1)), task('b')])).toThrow(RangeError);
  });

  it('reports a distance that matches the returned stops', () => {
    const random = seededRandom(1);
    for (const size of [1, 3, 8, 15, 40]) {
      const tasks = randomTasks(random, size, 4);

      const route = optimizePickingRoute(origin, tasks);

      expect(route.distance).toBeCloseTo(walkedDistance(origin, tasks, route.stops), 9);
    }
  });
});

describe('choosing the solver', () => {
  const sameLocations = (productCount: number, locationsPerProduct: number): PickTask[] =>
    Array.from({ length: productCount }, (_, product) => task(
      `product-${String(product)}`,
      ...Array.from({ length: locationsPerProduct }, (_, i) => onFloor(product, i)),
    ));
  const exactWork = (productCount: number, candidateCount: number): number =>
    (1 << productCount) * candidateCount * candidateCount;

  it('uses the exact solver while its work fits the budget', () => {
    expect(exactWork(14, 14 * 4)).toBeLessThanOrEqual(CONSTANTS.OPTIMIZER_EXACT_WORK_BUDGET);

    expect(optimizePickingRoute(origin, sameLocations(14, 4)).strategy).toBe('exact');
  });

  it('switches to the heuristic when the exact work exceeds the budget', () => {
    expect(exactWork(15, 15 * 4)).toBeGreaterThan(CONSTANTS.OPTIMIZER_EXACT_WORK_BUDGET);

    expect(optimizePickingRoute(origin, sameLocations(15, 4)).strategy).toBe('heuristic');
  });

  it('uses the heuristic above the maximum number of products for the exact solver', () => {
    const productCount = CONSTANTS.OPTIMIZER_MAX_EXACT_PRODUCTS + 1;

    expect(optimizePickingRoute(origin, sameLocations(productCount, 1)).strategy).toBe('heuristic');
  });
});

describe('exact solver', () => {
  it('finds the same shortest distance as trying every route', () => {
    const random = seededRandom(2);
    for (let order = 0; order < 60; order++) {
      const tasks = randomTasks(random, 1 + (order % 6), 3);
      const graph = new WarehouseGraph(origin, tasks);

      const route = solveExact(graph);

      expectValidRoute(graph, route, tasks);
      expect(graph.routeLength(route)).toBeCloseTo(bruteForceShortest(origin, tasks), 9);
    }
  });
});

describe('heuristic solver', () => {
  it('always returns a route that picks every product once, from its own locations', () => {
    const random = seededRandom(3);
    for (const size of [1, 2, 5, 12, 25, 60, 100]) {
      const tasks = randomTasks(random, size, 4);
      const graph = new WarehouseGraph(origin, tasks);

      expectValidRoute(graph, solveHeuristic(graph), tasks);
    }
  });

  it('is never shorter than the exact solver, and mostly finds the same distance', () => {
    const random = seededRandom(4);
    let optimal = 0;
    const orders = 40;
    for (let order = 0; order < orders; order++) {
      const graph = new WarehouseGraph(origin, randomTasks(random, 2 + (order % 9), 4));

      const heuristic = graph.routeLength(solveHeuristic(graph));
      const exact = graph.routeLength(solveExact(graph));

      expect(heuristic).toBeGreaterThanOrEqual(exact - 1e-9);
      if (heuristic - exact < 1e-9) optimal++;
    }
    expect(optimal / orders).toBeGreaterThanOrEqual(0.9);
  });
});
