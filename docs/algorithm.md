# How the route is optimized

The code lives in `src/modules/picking/optimizer/`.

## The problem

A worker starts at a given point and picks one unit of every ordered product. Each product can be stored at several
positions, and only positions with stock count. The optimizer chooses **which position** each product is taken from
and **in what order** to visit them, so that the walking distance is as short as possible. Distances are straight-line
3D distances, and the walk ends at the last pick.

This is the Generalized Travelling Salesman Problem (open path). It is NP-hard: no known method finds the shortest
route quickly for every order size. "Always walk to the nearest product" is not enough. With a start at 0 and
products at 1, −2 and 5, nearest-first walks 0 → 1 → −2 → 5 (distance 11), while the best route is
0 → −2 → 1 → 5 (distance 9).

## Two algorithms

- **Exact (Held–Karp dynamic programming, `exact-solver.ts`).** It remembers the shortest walk for every
  "set of picked products + current position" and builds bigger sets from smaller ones. The result is **provably the
  shortest route**.
- **Heuristic (multi-start local search, `heuristic-solver.ts` + `local-search.ts`).** From 32 different first stops
  it builds a route by always walking to the nearest unpicked product, then improves it while that helps: switch a
  product to another of its positions, reverse a section (2-opt), or move 1–3 stops elsewhere (Or-opt). The best of
  the 32 routes wins.

The service uses the exact algorithm while 2^products × positions² ≤ 10⁸ (`CONSTANTS.OPTIMIZER_EXACT_WORK_BUDGET`) and
products ≤ 20, otherwise the heuristic. This keeps every request under about 1 s.

## Comparison

| | Exact | Heuristic |
| --- | --- | --- |
| Result | Always the shortest route | Near-optimal: matched the shortest route in 98 % of test orders, at most about 5 % longer |
| Measured time | Up to about 0.35 s at the work budget | 100 products: about 0.25 s (4 positions each) to 0.6 s (8 each) |
| Time complexity | O(2ⁿ · P²) | O(n³ + n · P) per start and improvement pass |
| Memory | O(2ⁿ · P) | O(P²) |
| Used for | Up to 14–18 products (18 with 1 position per product, 14 with 4) | Larger orders, up to 100 products |
| Weak point | Time doubles with every extra product | No guarantee of the shortest route |

n = products in the order, P = candidate positions in total. Times are from a typical laptop and only show the order
of magnitude.

Up to 9 products the exact algorithm is both faster and optimal. From 10 products the heuristic is faster, but the
exact algorithm is still used as long as it fits the time budget, because route length matters more than
milliseconds.

## How it is tested

`tests/optimizer.test.ts` checks the optimizer without the HTTP layer:

- Small orders with a known answer, such as the nearest-first example above (distance 9, not 11).
- The solver choice exactly at the `CONSTANTS` limits (14 products × 4 positions exact, 15 × 4 heuristic).
- The exact solver gives the same distance as trying every possible route, on 60 random orders.
- The heuristic always picks every product once, from one of its own positions, is never shorter than the exact
  solver and matches it in at least 90 % of random orders.

Random orders use a fixed seed, so every run tests the same orders.
