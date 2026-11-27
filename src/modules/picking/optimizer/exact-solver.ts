/**
 * Exact solver: Held–Karp dynamic programming.
 *
 * A "state" is a set of already picked products plus the candidate the worker stands at. For every state the
 * table keeps the length of the shortest walk from the start that picks exactly those products and ends there.
 * Each state is extended by walking to a candidate of a product not picked yet, so bigger sets are built from
 * smaller ones and the shortest complete route is guaranteed.
 *
 * Time O(2^products · candidates²), memory O(2^products · candidates).
 */
import { NO_CANDIDATE, type Route, type WarehouseGraph } from './graph.js';

/** A set of products as a bit mask: bit p is set when product p is picked. */
type ProductSet = number;

export function solveExact(graph: WarehouseGraph): Route {
  const table = new HeldKarpTable(graph);
  table.extendAllWalks();
  return table.shortestRoute();
}

class HeldKarpTable {
  private readonly graph: WarehouseGraph;
  private readonly allProducts: ProductSet;
  private readonly productBitOf: Int32Array;
  private readonly shortestLength: Float64Array;
  private readonly previousCandidate: Int32Array;

  constructor(graph: WarehouseGraph) {
    const stateCount = (1 << graph.productCount) * graph.candidateCount;
    this.graph = graph;
    this.allProducts = (1 << graph.productCount) - 1;
    this.productBitOf = Int32Array.from(
      { length: graph.candidateCount },
      (_, candidate) => 1 << graph.productOf(candidate),
    );
    this.shortestLength = new Float64Array(stateCount).fill(Infinity);
    this.previousCandidate = new Int32Array(stateCount).fill(NO_CANDIDATE);
    this.startFromEveryCandidate();
  }

  /** The first stop can be any candidate: the walk then picks only that candidate's product. */
  private startFromEveryCandidate(): void {
    for (let candidate = 0; candidate < this.graph.candidateCount; candidate++) {
      const firstState = this.state(this.productBitOf[candidate]!, candidate);
      this.shortestLength[firstState] = this.graph.distanceFromStart(candidate);
    }
  }

  /** Goes through the sets in increasing order, so every set is final before it is extended. */
  extendAllWalks(): void {
    const { candidateCount } = this.graph;
    for (let picked: ProductSet = 1; picked < this.allProducts; picked++) {
      for (let from = 0; from < candidateCount; from++) {
        const lengthSoFar = this.shortestLength[this.state(picked, from)]!;
        if (lengthSoFar === Infinity || !this.containsProductOf(picked, from)) continue;
        this.extendWalk(picked, from, lengthSoFar);
      }
    }
  }

  /** Tries every candidate of every product not picked yet as the next stop after `from`. */
  private extendWalk(picked: ProductSet, from: number, lengthSoFar: number): void {
    for (let to = 0; to < this.graph.candidateCount; to++) {
      if (this.containsProductOf(picked, to)) continue;
      const next = this.state(this.withProductOf(picked, to), to);
      const length = lengthSoFar + this.graph.candidateDistance(from, to);
      if (length < this.shortestLength[next]!) {
        this.shortestLength[next] = length;
        this.previousCandidate[next] = from;
      }
    }
  }

  /** Picks the cheapest walk that contains every product and follows the stored steps back to the start. */
  shortestRoute(): Route {
    const route: Route = [];
    let picked = this.allProducts;
    for (let candidate = this.bestLastStop(); candidate !== NO_CANDIDATE;) {
      route.push(candidate);
      const previous = this.previousCandidate[this.state(picked, candidate)]!;
      picked = this.withoutProductOf(picked, candidate);
      candidate = previous;
    }
    return route.reverse();
  }

  private bestLastStop(): number {
    let best = 0;
    for (let candidate = 1; candidate < this.graph.candidateCount; candidate++) {
      if (this.completeLength(candidate) < this.completeLength(best)) best = candidate;
    }
    return best;
  }

  private completeLength(lastStop: number): number {
    return this.shortestLength[this.state(this.allProducts, lastStop)]!;
  }

  private state(picked: ProductSet, candidate: number): number {
    return picked * this.graph.candidateCount + candidate;
  }

  private containsProductOf(picked: ProductSet, candidate: number): boolean {
    return (picked & this.productBitOf[candidate]!) !== 0;
  }

  private withProductOf(picked: ProductSet, candidate: number): ProductSet {
    return picked | this.productBitOf[candidate]!;
  }

  private withoutProductOf(picked: ProductSet, candidate: number): ProductSet {
    return picked & ~this.productBitOf[candidate]!;
  }
}
