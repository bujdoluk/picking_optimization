import { CONSTANTS } from '../../../shared/constants.js';
import {
  alternativePositions,
  distanceBetween,
  positionAt,
  type Route,
  type WarehouseGraph,
} from './graph.js';

const {
  OPTIMIZER_EPSILON: EPSILON,
  OPTIMIZER_MAX_IMPROVEMENT_PASSES: MAX_IMPROVEMENT_PASSES,
  OPTIMIZER_MAX_OR_OPT_SEGMENT: MAX_OR_OPT_SEGMENT,
} = CONSTANTS;

interface Insertion {
  slot: number;
  segment: readonly number[];
}

export function improveRoute(graph: WarehouseGraph, route: Route): void {
  for (let pass = 0; pass < MAX_IMPROVEMENT_PASSES; pass++) {
    const switched = switchToCloserPositions(graph, route);
    const reversed = reverseSegments(graph, route);
    const relocated = relocateSegments(graph, route);
    if (!switched && !reversed && !relocated) return;
  }
}

function switchToCloserPositions(graph: WarehouseGraph, route: Route): boolean {
  let improved = false;
  for (let i = 0; i < route.length; i++) {
    const before = positionAt(route, i - 1);
    const after = positionAt(route, i + 1);
    const current = route[i]!;
    const detour = (position: number): number =>
      distanceBetween(graph, before, position) + distanceBetween(graph, position, after);

    let best = current;
    for (const candidate of alternativePositions(graph, current)) {
      if (detour(candidate) < detour(best) - EPSILON) best = candidate;
    }
    if (best !== current) {
      route[i] = best;
      improved = true;
    }
  }
  return improved;
}

function reverseSegments(graph: WarehouseGraph, route: Route): boolean {
  let improved = false;
  for (let i = 0; i < route.length - 1; i++) {
    for (let j = i + 1; j < route.length; j++) {
      const before = positionAt(route, i - 1);
      const after = positionAt(route, j + 1);
      const first = route[i]!;
      const last = route[j]!;

      const currentLength = distanceBetween(graph, before, first) + distanceBetween(graph, last, after);
      const reversedLength = distanceBetween(graph, before, last) + distanceBetween(graph, first, after);
      if (reversedLength < currentLength - EPSILON) {
        reverseInPlace(route, i, j);
        improved = true;
      }
    }
  }
  return improved;
}

function relocateSegments(graph: WarehouseGraph, route: Route): boolean {
  let improved = false;
  for (let length = 1; length <= MAX_OR_OPT_SEGMENT; length++) {
    for (let i = 0; i + length <= route.length; i++) {
      const segment = route.slice(i, i + length);
      const first = segment[0]!;
      const last = segment[length - 1]!;
      const before = positionAt(route, i - 1);
      const after = positionAt(route, i + length);
      const savedByRemoval = distanceBetween(graph, before, first) + distanceBetween(graph, last, after)
        - distanceBetween(graph, before, after);

      const variants = length === 1
        ? alternativePositions(graph, first).map((position) => [position])
        : [segment, [...segment].reverse()];
      const rest = [...route.slice(0, i), ...route.slice(i + length)];

      const insertion = findBestInsertion(graph, rest, variants, savedByRemoval - EPSILON);
      if (insertion) {
        rest.splice(insertion.slot, 0, ...insertion.segment);
        route.splice(0, route.length, ...rest);
        improved = true;
      }
    }
  }
  return improved;
}

function findBestInsertion(
  graph: WarehouseGraph,
  route: readonly number[],
  variants: readonly (readonly number[])[],
  maxAddedLength: number,
): Insertion | undefined {
  let best: Insertion | undefined;
  let bestAddedLength = maxAddedLength;

  for (let slot = 0; slot <= route.length; slot++) {
    const before = positionAt(route, slot - 1);
    const after = positionAt(route, slot);
    const removedLength = distanceBetween(graph, before, after);

    for (const segment of variants) {
      const addedLength = distanceBetween(graph, before, segment[0]!)
        + distanceBetween(graph, segment[segment.length - 1]!, after) - removedLength;
      if (addedLength < bestAddedLength) {
        bestAddedLength = addedLength;
        best = { slot, segment };
      }
    }
  }
  return best;
}

function reverseInPlace(route: Route, from: number, to: number): void {
  for (let i = from, j = to; i < j; i++, j--) {
    const swapped = route[i]!;
    route[i] = route[j]!;
    route[j] = swapped;
  }
}
