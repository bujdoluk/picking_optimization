import { CONSTANTS } from '../../../shared/constants.js';
import { calculateDistance, type Point3D } from './geometry.js';

export interface CandidateLocation extends Point3D {
  positionId: string;
}

export interface PickTask {
  productId: string;
  locations: readonly CandidateLocation[];
}

/** Candidates in the order the worker visits them. */
export type Route = number[];

/** Stands for the starting point before the first stop, and for "nothing" after the last stop. */
export const NO_CANDIDATE = CONSTANTS.OPTIMIZER_NO_CANDIDATE;

/**
 * The picking problem in a form the solvers can work with quickly.
 *
 * Every location of every product gets a number, a "candidate": the optimizer must choose exactly one
 * candidate per product and an order to visit them. All distances between candidates are computed once
 * here, so the solvers only look them up.
 */
export class WarehouseGraph {
  readonly productCount: number;
  readonly candidateCount: number;
  private readonly productIds: readonly string[];
  private readonly locations: readonly CandidateLocation[];
  private readonly productOfCandidate: Int32Array;
  private readonly candidatesOfProduct: readonly (readonly number[])[];
  private readonly distancesFromStart: Float64Array;
  private readonly distances: Float64Array;

  constructor(start: Point3D, tasks: readonly PickTask[]) {
    const locations: CandidateLocation[] = [];
    const productOfCandidate: number[] = [];
    const candidatesOfProduct = tasks.map((task, product) =>
      task.locations.map((location) => {
        productOfCandidate.push(product);
        return locations.push(location) - 1;
      }));

    const candidateCount = locations.length;
    const distancesFromStart = new Float64Array(candidateCount);
    const distances = new Float64Array(candidateCount * candidateCount);
    locations.forEach((from, fromIndex) => {
      distancesFromStart[fromIndex] = calculateDistance(start, from);
      locations.forEach((to, toIndex) => {
        distances[fromIndex * candidateCount + toIndex] = calculateDistance(from, to);
      });
    });

    this.productCount = tasks.length;
    this.candidateCount = candidateCount;
    this.productIds = tasks.map((task) => task.productId);
    this.locations = locations;
    this.productOfCandidate = Int32Array.from(productOfCandidate);
    this.candidatesOfProduct = candidatesOfProduct;
    this.distancesFromStart = distancesFromStart;
    this.distances = distances;
  }

  /** Walking distance between two stops; `NO_CANDIDATE` as `from` means the start, as `to` the end of the route. */
  distance(from: number, to: number): number {
    if (to === NO_CANDIDATE) return 0;
    if (from === NO_CANDIDATE) return this.distancesFromStart[to]!;
    return this.distances[from * this.candidateCount + to]!;
  }

  /** Distance between two real candidates, without the `NO_CANDIDATE` checks of `distance`; for hot loops. */
  candidateDistance(from: number, to: number): number {
    return this.distances[from * this.candidateCount + to]!;
  }

  distanceFromStart(candidate: number): number {
    return this.distancesFromStart[candidate]!;
  }

  /** Index of the product (0 … productCount - 1) that this candidate stores. */
  productOf(candidate: number): number {
    return this.productOfCandidate[candidate]!;
  }

  productIdOf(candidate: number): string {
    return this.productIds[this.productOf(candidate)]!;
  }

  locationOf(candidate: number): CandidateLocation {
    return this.locations[candidate]!;
  }

  /** All candidates of the same product, including the candidate itself. */
  alternativesFor(candidate: number): readonly number[] {
    return this.candidatesOfProduct[this.productOf(candidate)]!;
  }

  routeLength(route: readonly number[]): number {
    let length = 0;
    let previous: number = NO_CANDIDATE;
    for (const candidate of route) {
      length += this.distance(previous, candidate);
      previous = candidate;
    }
    return length;
  }
}

/** The candidate at `index`, or `NO_CANDIDATE` before the first and after the last stop. */
export function candidateAt(route: readonly number[], index: number): number {
  return index < 0 || index >= route.length ? NO_CANDIDATE : route[index]!;
}
