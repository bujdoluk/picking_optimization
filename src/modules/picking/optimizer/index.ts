import { CONSTANTS } from '../../../shared/constants.js';
import { ERROR_MESSAGES } from '../../../shared/messages.js';
import { solveExact } from './exact-solver.js';
import type { Point3D } from './geometry.js';
import { buildGraph, routeLength, type PickTask, type WarehouseGraph } from './graph.js';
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

  const graph = buildGraph(start, tasks);
  const strategy = chooseStrategy(graph);
  const route = strategy === 'exact' ? solveExact(graph) : solveHeuristic(graph);

  return {
    distance: routeLength(graph, route),
    stops: route.map((position) => ({
      productId: tasks[graph.productOfPosition[position]!]!.productId,
      positionId: graph.locations[position]!.positionId,
    })),
    strategy,
  };
}

function chooseStrategy(graph: WarehouseGraph): OptimizationStrategy {
  if (graph.productCount > CONSTANTS.OPTIMIZER_MAX_EXACT_PRODUCTS) return 'heuristic';
  const exactWork = (1 << graph.productCount) * graph.positionCount * graph.positionCount;
  return exactWork <= CONSTANTS.OPTIMIZER_EXACT_WORK_BUDGET ? 'exact' : 'heuristic';
}
