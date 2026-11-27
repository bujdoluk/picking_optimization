/**
 * Picking route optimizer: chooses one location per product and the order to visit them, so that the walk from
 * the start to the last pick is as short as possible (Generalized Travelling Salesman Problem, open path).
 *
 * Small orders are solved exactly; larger ones with a heuristic, so every request stays within about 1 s.
 * See docs/algorithm.md.
 */
import { CONSTANTS } from '../../../shared/constants.js';
import { ERROR_MESSAGES } from '../../../shared/messages.js';
import { solveExact } from './exact-solver.js';
import type { Point3D } from './geometry.js';
import { WarehouseGraph, type PickTask } from './graph.js';
import { solveHeuristic } from './heuristic-solver.js';

export type { CandidateLocation, PickTask } from './graph.js';

export type OptimizationStrategy = 'exact' | 'heuristic';

export interface RouteStop {
  productId: string;
  positionId: string;
}

export interface PickingRoute {
  distance: number;
  stops: RouteStop[];
  strategy: OptimizationStrategy;
}

export function optimizePickingRoute(start: Point3D, tasks: readonly PickTask[]): PickingRoute {
  const taskWithoutLocations = tasks.find((task) => task.locations.length === 0);
  if (taskWithoutLocations) {
    throw new RangeError(ERROR_MESSAGES.noCandidateLocations(taskWithoutLocations.productId));
  }
  if (tasks.length === 0) {
    return { distance: 0, stops: [], strategy: 'exact' };
  }

  const graph = new WarehouseGraph(start, tasks);
  const strategy = chooseStrategy(graph);
  const route = strategy === 'exact' ? solveExact(graph) : solveHeuristic(graph);

  return {
    distance: graph.routeLength(route),
    stops: route.map((candidate) => ({
      productId: graph.productIdOf(candidate),
      positionId: graph.locationOf(candidate).positionId,
    })),
    strategy,
  };
}

/** Exact while its work, 2^products · candidates², fits the budget; otherwise the heuristic. */
function chooseStrategy(graph: WarehouseGraph): OptimizationStrategy {
  if (graph.productCount > CONSTANTS.OPTIMIZER_MAX_EXACT_PRODUCTS) return 'heuristic';
  const exactWork = (1 << graph.productCount) * graph.candidateCount * graph.candidateCount;
  return exactWork <= CONSTANTS.OPTIMIZER_EXACT_WORK_BUDGET ? 'exact' : 'heuristic';
}
