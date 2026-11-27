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
| Result | Always the shortest route | Near-optimal: matched the shortest route in 98 % of test orders |
| Time complexity | O(2ⁿ · P²) | O(n³ + n · P) per start and improvement pass |
| Memory | O(2ⁿ · P) | O(P²) |
| Used for | Up to 14–18 products (18 with 1 position per product, 14 with 4) | Larger orders, up to 100 products |
| Weak point | Time doubles with every extra product | No guarantee of the shortest route |

n = products in the order, P = candidate positions in total.

Measured on random warehouse-shaped orders (1–4 positions per product, 3 floors), average time per order:

| Products | Positions | Exact | Heuristic | Heuristic longer than exact | Service uses |
| ---: | ---: | ---: | ---: | :--- | :--- |
| 1 | 2 | < 0.01 ms | 0.01 ms | 0 of 30 orders | exact |
| 2 | 5 | 0.01 ms | 0.04 ms | 0 of 30 | exact |
| 3 | 7 | 0.01 ms | 0.11 ms | 0 of 30 | exact |
| 4 | 10 | 0.01 ms | 0.23 ms | 0 of 30 | exact |
| 5 | 13 | 0.03 ms | 0.46 ms | 0 of 30 | exact |
| 6 | 15 | 0.08 ms | 0.66 ms | 1 of 30 | exact |
| 7 | 18 | 0.26 ms | 1.2 ms | 0 of 30 | exact |
| 8 | 19 | 0.62 ms | 1.5 ms | 0 of 30 | exact |
| 9 | 22 | 1.6 ms | 2.2 ms | 1 of 30 | exact |
| 10 | 25 | 4.2 ms | 3.6 ms | 1 of 30 | exact |
| 11 | 28 | 9.6 ms | 4.3 ms | 1 of 30 | exact |
| 12 | 29 | 20 ms | 5.2 ms | 0 of 30 | exact |
| 13 | 38 | 66 ms | 7.8 ms | 1 of 5 | exact |
| 14 | 33 | 109 ms | 7.4 ms | 0 of 5 | exact |
| 15 | 39 | 270 ms | 9.4 ms | 0 of 5 | exact |
| 16 | 38 | 523 ms | 9.0 ms | 1 of 5 | exact or heuristic |
| 20 | 49 | ~12 s (estimate) | 15 ms | – | heuristic |
| 50 | 119 | impossible | 97 ms | – | heuristic |
| 100 | 245 | impossible | 422 ms | – | heuristic |

Up to 9 products the exact algorithm is both faster and optimal. From 10 products the heuristic is faster, but the
exact algorithm is still used as long as it fits the time budget, because route length matters more than
milliseconds.
