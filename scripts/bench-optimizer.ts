import { performance } from 'node:perf_hooks';
import { optimizePickingRoute, type PickTask } from '../src/modules/picking/optimizer/index.js';

const SEED = 20_251_126;
const ORDER_SIZES = [5, 10, 12, 14, 20, 50, 100];
const ORDERS_PER_SIZE = 5;
const RUNS_PER_ORDER = 7;
const WARMUP_RUNS = 2;
const MAX_POSITIONS_PER_PRODUCT = 4;
const WAREHOUSE = { maxX: 90, maxY: 12, floors: [0, 100, 200] };
const START = { x: 0, y: 0, z: 0 };

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function randomOrder(random: () => number, productCount: number): PickTask[] {
  return Array.from({ length: productCount }, (_, product) => ({
    productId: `product-${String(product)}`,
    locations: Array.from({ length: 1 + Math.floor(random() * MAX_POSITIONS_PER_PRODUCT) }, (_, position) => ({
      positionId: `position-${String(product)}-${String(position)}`,
      x: Math.round(random() * WAREHOUSE.maxX),
      y: Math.round(random() * WAREHOUSE.maxY),
      z: WAREHOUSE.floors[Math.floor(random() * WAREHOUSE.floors.length)] ?? 0,
    })),
  }));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function benchmark(productCount: number, random: () => number) {
  const timings: number[] = [];
  const strategies = new Set<string>();
  let totalDistance = 0;
  let positionCount = 0;

  for (let order = 0; order < ORDERS_PER_SIZE; order++) {
    const tasks = randomOrder(random, productCount);
    positionCount += tasks.reduce((sum, task) => sum + task.locations.length, 0);

    for (let run = 0; run < WARMUP_RUNS + RUNS_PER_ORDER; run++) {
      const startedAt = performance.now();
      const route = optimizePickingRoute(START, tasks);
      const elapsed = performance.now() - startedAt;

      if (run >= WARMUP_RUNS) timings.push(elapsed);
      if (run === 0) {
        totalDistance += route.distance;
        strategies.add(route.strategy);
      }
    }
  }

  return {
    'products': productCount,
    'avg positions': Math.round(positionCount / ORDERS_PER_SIZE),
    'strategy': [...strategies].join('+'),
    'median ms': Number(median(timings).toFixed(2)),
    'max ms': Number(Math.max(...timings).toFixed(2)),
    'total distance': Number(totalDistance.toFixed(3)),
  };
}

const random = mulberry32(SEED);
console.table(ORDER_SIZES.map((size) => benchmark(size, random)));
