/**
 * Local search: repeatedly applies small changes to a route while they make it shorter.
 *
 * - Position switch: pick a product from another of its locations.
 * - 2-opt: reverse a section of the route.
 * - Or-opt: move a chain of 1–3 stops to another place in the route, optionally reversed.
 *
 * Each move only compares the few distances it changes, so one pass costs O(products³ + products · candidates).
 * Routes are changed in place.
 */
import { CONSTANTS } from '../../../shared/constants.js';
import { candidateAt, type Route, type WarehouseGraph } from './graph.js';

const {
  OPTIMIZER_EPSILON: EPSILON,
  OPTIMIZER_MAX_IMPROVEMENT_PASSES: MAX_IMPROVEMENT_PASSES,
  OPTIMIZER_MAX_OR_OPT_SEGMENT: MAX_OR_OPT_SEGMENT,
} = CONSTANTS;

interface Insertion {
  slot: number;
  segment: readonly number[];
}

/** Applies all three moves until a whole pass finds no improvement, or the pass limit is reached. */
export function improveRoute(graph: WarehouseGraph, route: Route): void {
  for (let pass = 0; pass < MAX_IMPROVEMENT_PASSES; pass++) {
    const switched = switchToCloserPositions(graph, route);
    const reversed = reverseSegments(graph, route);
    const relocated = relocateSegments(graph, route);
    if (!switched && !reversed && !relocated) return;
  }
}

/** Position switch: for every stop, uses the location of its product that makes the detour shortest. */
function switchToCloserPositions(graph: WarehouseGraph, route: Route): boolean {
  let improved = false;
  for (let i = 0; i < route.length; i++) {
    const before = candidateAt(route, i - 1);
    const after = candidateAt(route, i + 1);
    const current = route[i]!;
    const detour = (candidate: number): number => graph.distance(before, candidate) + graph.distance(candidate, after);

    let best = current;
    for (const alternative of graph.alternativesFor(current)) {
      if (detour(alternative) < detour(best) - EPSILON) best = alternative;
    }
    if (best !== current) {
      route[i] = best;
      improved = true;
    }
  }
  return improved;
}

/** 2-opt: reverses the stops from `i` to `j` when that shortens the two connections at its ends. */
function reverseSegments(graph: WarehouseGraph, route: Route): boolean {
  let improved = false;
  for (let i = 0; i < route.length - 1; i++) {
    for (let j = i + 1; j < route.length; j++) {
      const before = candidateAt(route, i - 1);
      const after = candidateAt(route, j + 1);
      const first = route[i]!;
      const last = route[j]!;

      const currentLength = graph.distance(before, first) + graph.distance(last, after);
      const reversedLength = graph.distance(before, last) + graph.distance(first, after);
      if (reversedLength < currentLength - EPSILON) {
        reverseInPlace(route, i, j);
        improved = true;
      }
    }
  }
  return improved;
}

/**
 * Or-opt: takes out a chain of 1–3 stops and puts it back where it adds the least distance. A single stop may
 * also come back at another location of its product; a longer chain may come back reversed.
 */
function relocateSegments(graph: WarehouseGraph, route: Route): boolean {
  let improved = false;
  for (let length = 1; length <= MAX_OR_OPT_SEGMENT; length++) {
    for (let i = 0; i + length <= route.length; i++) {
      const segment = route.slice(i, i + length);
      const first = segment[0]!;
      const last = segment[length - 1]!;
      const before = candidateAt(route, i - 1);
      const after = candidateAt(route, i + length);
      const savedByRemoval = graph.distance(before, first) + graph.distance(last, after)
        - graph.distance(before, after);

      const variants = length === 1
        ? graph.alternativesFor(first).map((candidate) => [candidate])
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

/** The slot and variant that add the least distance, if that is less than `maxAddedLength`. */
function findBestInsertion(
  graph: WarehouseGraph,
  route: readonly number[],
  variants: readonly (readonly number[])[],
  maxAddedLength: number,
): Insertion | undefined {
  let best: Insertion | undefined;
  let bestAddedLength = maxAddedLength;

  for (let slot = 0; slot <= route.length; slot++) {
    const before = candidateAt(route, slot - 1);
    const after = candidateAt(route, slot);
    const removedLength = graph.distance(before, after);

    for (const segment of variants) {
      const addedLength = graph.distance(before, segment[0]!)
        + graph.distance(segment[segment.length - 1]!, after) - removedLength;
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
