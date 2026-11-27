/**
 * Heuristic solver for orders too large for the exact solver: multi-start local search.
 *
 * From several first stops spread across the warehouse it builds a route by always walking to the nearest
 * product not picked yet, improves that route with local search (see `local-search.ts`) and keeps the shortest
 * result. The route is near-optimal, but not guaranteed to be the shortest.
 *
 * Time O(starts · passes · (products³ + products · candidates)).
 */
import { CONSTANTS } from '../../../shared/constants.js';
import { NO_CANDIDATE, type Route, type WarehouseGraph } from './graph.js';
import { improveRoute } from './local-search.js';

export function solveHeuristic(graph: WarehouseGraph): Route {
  let bestRoute: Route = [];
  let bestLength = Infinity;

  for (const firstStop of spreadFirstStops(graph, CONSTANTS.OPTIMIZER_HEURISTIC_STARTS)) {
    const route = nearestNeighbourRoute(graph, firstStop);
    improveRoute(graph, route);

    const length = graph.routeLength(route);
    if (length < bestLength - CONSTANTS.OPTIMIZER_EPSILON) {
      bestRoute = route;
      bestLength = length;
    }
  }
  return bestRoute;
}

/** Up to `count` first stops, evenly spread from the closest to the farthest candidate from the start. */
function spreadFirstStops(graph: WarehouseGraph, count: number): number[] {
  const byDistanceFromStart = Array.from({ length: graph.candidateCount }, (_, candidate) => candidate)
    .sort((a, b) => graph.distanceFromStart(a) - graph.distanceFromStart(b));
  const stopCount = Math.max(1, Math.min(count, graph.candidateCount));
  const firstStops = new Set<number>();
  for (let i = 0; i < stopCount; i++) {
    firstStops.add(byDistanceFromStart[Math.floor((i * graph.candidateCount) / stopCount)]!);
  }
  return [...firstStops];
}

/** Starts at `firstStop`, then always walks to the nearest candidate of a product not picked yet. */
function nearestNeighbourRoute(graph: WarehouseGraph, firstStop: number): Route {
  const isProductPicked = new Uint8Array(graph.productCount);
  const route: Route = [firstStop];
  isProductPicked[graph.productOf(firstStop)] = 1;
  let current = firstStop;

  for (let step = 1; step < graph.productCount; step++) {
    let nearest: number = NO_CANDIDATE;
    let nearestDistance = Infinity;
    for (let candidate = 0; candidate < graph.candidateCount; candidate++) {
      if (isProductPicked[graph.productOf(candidate)] === 1) continue;
      const distance = graph.distance(current, candidate);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = candidate;
      }
    }
    route.push(nearest);
    isProductPicked[graph.productOf(nearest)] = 1;
    current = nearest;
  }
  return route;
}
