import { NO_POSITION, type Route, type WarehouseGraph } from './graph.js';

type ProductSet = number;

const contains = (products: ProductSet, productBit: number): boolean => (products & productBit) !== 0;

export function solveExact(graph: WarehouseGraph): Route {
  const { productCount, positionCount, distanceMatrix } = graph;
  const productBit = Int32Array.from(graph.productOfPosition, (product) => 1 << product);
  const allProducts: ProductSet = (1 << productCount) - 1;
  const stateCount = (allProducts + 1) * positionCount;
  const state = (picked: ProductSet, position: number): number => picked * positionCount + position;

  const shortestLength = new Float64Array(stateCount).fill(Infinity);
  const previousPosition = new Int32Array(stateCount).fill(NO_POSITION);

  for (let position = 0; position < positionCount; position++) {
    shortestLength[state(productBit[position]!, position)] = graph.distanceFromStart[position]!;
  }

  for (let picked = 1; picked < allProducts; picked++) {
    for (let from = 0; from < positionCount; from++) {
      const lengthSoFar = shortestLength[state(picked, from)]!;
      if (lengthSoFar === Infinity || !contains(picked, productBit[from]!)) continue;

      for (let to = 0; to < positionCount; to++) {
        if (contains(picked, productBit[to]!)) continue;
        const next = state(picked | productBit[to]!, to);
        const candidateLength = lengthSoFar + distanceMatrix[from * positionCount + to]!;
        if (candidateLength < shortestLength[next]!) {
          shortestLength[next] = candidateLength;
          previousPosition[next] = from;
        }
      }
    }
  }

  let last = 0;
  for (let position = 1; position < positionCount; position++) {
    if (shortestLength[state(allProducts, position)]! < shortestLength[state(allProducts, last)]!) last = position;
  }

  const route: Route = [];
  let picked = allProducts;
  for (let position = last; position !== NO_POSITION;) {
    route.push(position);
    const previous = previousPosition[state(picked, position)]!;
    picked ^= productBit[position]!;
    position = previous;
  }
  return route.reverse();
}
