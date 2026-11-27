import { CONSTANTS } from '../../../shared/constants.js';
import { distanceBetween, NO_POSITION, routeLength, type Route, type WarehouseGraph } from './graph.js';
import { improveRoute } from './local-search.js';

export function solveHeuristic(graph: WarehouseGraph): Route {
  let bestRoute: Route = [];
  let bestLength = Infinity;

  for (const firstStop of spreadFirstStops(graph, CONSTANTS.OPTIMIZER_HEURISTIC_STARTS)) {
    const route = nearestNeighbourRoute(graph, firstStop);
    improveRoute(graph, route);

    const length = routeLength(graph, route);
    if (length < bestLength - CONSTANTS.OPTIMIZER_EPSILON) {
      bestRoute = route;
      bestLength = length;
    }
  }
  return bestRoute;
}

function spreadFirstStops(graph: WarehouseGraph, count: number): number[] {
  const byDistanceFromStart = Array.from({ length: graph.positionCount }, (_, position) => position)
    .sort((a, b) => graph.distanceFromStart[a]! - graph.distanceFromStart[b]!);
  const stopCount = Math.max(1, Math.min(count, graph.positionCount));
  const firstStops = new Set<number>();
  for (let i = 0; i < stopCount; i++) {
    firstStops.add(byDistanceFromStart[Math.floor((i * graph.positionCount) / stopCount)]!);
  }
  return [...firstStops];
}

function nearestNeighbourRoute(graph: WarehouseGraph, firstStop: number): Route {
  const isProductPicked = new Uint8Array(graph.productCount);
  const route: Route = [firstStop];
  isProductPicked[graph.productOfPosition[firstStop]!] = 1;
  let current = firstStop;

  for (let step = 1; step < graph.productCount; step++) {
    let nearest: number = NO_POSITION;
    let nearestDistance = Infinity;
    for (let position = 0; position < graph.positionCount; position++) {
      if (isProductPicked[graph.productOfPosition[position]!] === 1) continue;
      const distance = distanceBetween(graph, current, position);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = position;
      }
    }
    route.push(nearest);
    isProductPicked[graph.productOfPosition[nearest]!] = 1;
    current = nearest;
  }
  return route;
}
