import { ROUTE_OPTIMIZER } from '../../../shared/constants.js';
import { calculateDistance, type Point3D } from './geometry.js';

export interface CandidateLocation extends Point3D {
  positionId: string;
}

export interface PickTask {
  productId: string;
  locations: readonly CandidateLocation[];
}

export type Route = number[];

export const NO_POSITION = ROUTE_OPTIMIZER.NO_POSITION;

export interface WarehouseGraph {
  productCount: number;
  positionCount: number;
  locations: CandidateLocation[];
  productOfPosition: Int32Array;
  positionsOfProduct: number[][];
  distanceFromStart: Float64Array;
  distanceMatrix: Float64Array;
}

export function buildGraph(start: Point3D, tasks: readonly PickTask[]): WarehouseGraph {
  const locations: CandidateLocation[] = [];
  const productOfPosition: number[] = [];
  const positionsOfProduct: number[][] = tasks.map(() => []);

  tasks.forEach((task, product) => {
    for (const location of task.locations) {
      positionsOfProduct[product]?.push(locations.length);
      locations.push(location);
      productOfPosition.push(product);
    }
  });

  const positionCount = locations.length;
  const distanceFromStart = new Float64Array(positionCount);
  const distanceMatrix = new Float64Array(positionCount * positionCount);

  for (let from = 0; from < positionCount; from++) {
    const origin = locations[from]!;
    distanceFromStart[from] = calculateDistance(start, origin);
    for (let to = 0; to < positionCount; to++) {
      distanceMatrix[from * positionCount + to] = calculateDistance(origin, locations[to]!);
    }
  }

  return {
    productCount: tasks.length,
    positionCount,
    locations,
    productOfPosition: Int32Array.from(productOfPosition),
    positionsOfProduct,
    distanceFromStart,
    distanceMatrix,
  };
}

export function distanceBetween(graph: WarehouseGraph, from: number, to: number): number {
  if (to === NO_POSITION) return 0;
  if (from === NO_POSITION) return graph.distanceFromStart[to]!;
  return graph.distanceMatrix[from * graph.positionCount + to]!;
}

export function routeLength(graph: WarehouseGraph, route: readonly number[]): number {
  let length = 0;
  let previous: number = NO_POSITION;
  for (const position of route) {
    length += distanceBetween(graph, previous, position);
    previous = position;
  }
  return length;
}

export function positionAt(route: readonly number[], index: number): number {
  return index < 0 || index >= route.length ? NO_POSITION : route[index]!;
}

export function alternativePositions(graph: WarehouseGraph, position: number): readonly number[] {
  return graph.positionsOfProduct[graph.productOfPosition[position]!] ?? [];
}
