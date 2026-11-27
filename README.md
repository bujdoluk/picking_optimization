# Picking Optimization API

HTTP service that computes the fastest way to pick the products of a warehouse order. It fetches product positions from
the GymBeam warehouse API, chooses **which position** each product is picked from, and **in which order**, so that
the worker's path is as short as possible.

Built with Node.js 24, TypeScript and Express 5 as part of the GymBeam Node.js developer case study.

- [Quick start](#quick-start)
- [API](#api)
- [How the optimization works](#how-the-optimization-works)
- [Assumptions & design decisions](#assumptions--design-decisions)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Development](#development)
- [Technologies](#technologies)

## Quick start

Requires **Node.js 24+** (see `.nvmrc`) and npm.

```bash
npm install
cp .env.example .env    # then set WAREHOUSE_API_KEY (key from the case study, Appendix A)
npm run dev             # http://localhost:3000 with hot reload and pretty logs
```

Try it:

```bash
curl -X POST http://localhost:3000/picking/optimize \
  -H "content-type: application/json" \
  -d '{"products":["product-1","product-2"],"startingPosition":{"x":0,"y":0,"z":0}}'
```

```json
{
  "distance": 14,
  "pickingOrder": [
    { "productId": "product-1", "positionId": "position-31" },
    { "productId": "product-2", "positionId": "position-241" }
  ]
}
```

Interactive API docs: **http://localhost:3000/docs**

### With Docker (Nginx + 3 API instances + Redis)

```bash
cp .env.example .env    # set WAREHOUSE_API_KEY
docker compose up --build
```

### Production build without Docker

```bash
npm run build && npm start
```

## API

| Method | Path                 | Description                                         |
| ------ | -------------------- | --------------------------------------------------- |
| POST   | `/picking/optimize`  | Computes the optimal picking route for an order     |
| GET    | `/health`            | Liveness probe → `{"status":"ok","uptime":12.3}`    |
| GET    | `/docs`              | Swagger UI                                          |
| GET    | `/openapi.json`      | OpenAPI 3.1 document, generated from the zod schemas |

### `POST /picking/optimize`

**Request**

```json
{
  "products": ["product-1", "product-3"],
  "startingPosition": { "x": 50, "y": 5, "z": 100 }
}
```

| Field              | Rules                                                                        |
| ------------------ | ---------------------------------------------------------------------------- |
| `products`         | 1–100 product IDs (limit configurable), each a non-empty string ≤ 100 chars, **no duplicates** |
| `startingPosition` | `x`, `y`, `z` – finite numbers (`z` is the floor level: 0, 100, 200, …)       |
| other fields       | rejected, so typos such as `startPosition` are reported instead of ignored   |

**Response `200`**

```json
{
  "distance": 33,
  "pickingOrder": [
    { "productId": "product-3", "positionId": "position-373" },
    { "productId": "product-1", "positionId": "position-404" }
  ]
}
```

- `distance`: total path length from the starting position to the last pick, **rounded to a whole number**. The
  optimization itself works with exact values.
- `pickingOrder`: the positions to visit, in order. Exactly one position per ordered product.

The response has exactly these two fields, as in the assignment's example output. If any product cannot be picked,
the whole order is rejected with an error instead (see below).

**Errors** (one consistent format: `{ "error": { "code", "message", "requestId", "details?" } }`)

| Status | Code                    | When                                                                  |
| ------ | ----------------------- | --------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`      | The request body breaks the rules above (all problems are listed in `details`) |
| 400    | `INVALID_JSON`          | Malformed JSON                                                        |
| 422    | `PRODUCTS_UNAVAILABLE`  | Some products are not found or out of stock; the message lists them, e.g. `product-999: not found; product-7: out of stock` |
| 429    | `TOO_MANY_REQUESTS`     | Rate limit exceeded                                                   |
| 502    | `WAREHOUSE_UNAVAILABLE` | The warehouse API failed for at least one ordered product (after retries) |
| 504    | `WAREHOUSE_TIMEOUT`     | Every failed warehouse lookup timed out                               |

A failed lookup wins over a missing product: without that product's positions the order may still be valid, so the
client should retry. If a product is still missing on the retry, the client then gets the `422`.

## How the optimization works

The worker must visit **one** position of every ordered product, and each product can be stored at several positions.
Choosing both *which* position and *in which order* to visit them, while minimizing total distance, is the
**Generalized Travelling Salesman Problem** (open-path variant). It is NP-hard, so the service picks a strategy by
problem size (`src/modules/picking/optimizer/index.ts`):

1. **Exact – Held–Karp dynamic programming** for orders up to 14–18 products (18 with one position per product,
   14 with four).
   `cost[set of picked products][position]` holds the shortest path from the start that picks exactly that set and
   ends at that position. The result is **provably optimal**. Complexity: O(2ⁿ · S²) time, where n is the number of
   products and S the number of candidate positions. The service uses it while 2ⁿ · S² ≤ 10⁸, which takes at most about
   0.75 s. That limit keeps every request within a 1 s budget while giving the shortest possible route for as many
   orders as possible.
2. **Heuristic – multi-start local search** for larger orders:
   - **Construction:** nearest neighbour (always walk to the closest position of any product not picked yet), started
     from 32 different first stops spread across the warehouse.
   - **Improvement:** each route is improved until no move helps, using:
     - **position re-selection**: switch a stop to another position of the same product if that shortens the path;
     - **2-opt**: reverse a sub-sequence of stops;
     - **Or-opt**: move a chain of 1–3 stops to a better place (optionally reversed). This captures moves like
       "pick these products during the earlier visit to their floor".
   - The best route wins.

Measured against the exact solver on 300 random warehouse-shaped orders (10 products, 1–7 positions each, 3 floors),
the heuristic is on average **0.12 % above the optimum** (worst case 4.6 %). Above the exact limit the route is
therefore near-optimal, but not proven shortest: finding the guaranteed shortest route for large orders is NP-hard and
would take hours. A 100-product order with 1–4 positions per product is solved in about 0.5 s.

The optimizer runs on the request's event loop. A large order keeps its API instance busy for up to about 1 s, and
other requests to that instance wait meanwhile. With 3 instances behind Nginx and the rate limit, this is acceptable
for the expected traffic.

The algorithm is a **pure module**: no I/O and no framework code, and it is deterministic. All distances are
computed once in `buildGraph` with `calculateDistance` (`geometry.ts`), so a more realistic metric, such as aisle
walking plus an elevator cost per floor change, only changes that function, not the solvers.

## Assumptions & design decisions

| Topic | Decision |
| --- | --- |
| Distance | 3D Euclidean distance between points, ignoring obstacles, as the assignment requires. The z axis (floor) is included like any other axis. |
| End of route | The path ends at the last pick. There is no return to the start, because the assignment asks for the "path to pick up ordered products". |
| Quantities | Each ordered product is picked once (per the assignment). Positions with `quantity: 0` are never chosen. Worker carts have unlimited capacity. |
| Duplicates | Duplicate product IDs are rejected with 400, because the assignment states the ordered quantity of each product is one. |
| Unavailable products | The response keeps exactly the assignment's shape, so an order with a product that is not found or out of stock is rejected (422) and lists those products. A failed warehouse lookup fails the order with 502/504. |
| Shared positions | Two products may be stored at the same position. Visiting it costs distance 0 for the second product. |
| Distance rounding | `distance` is rounded to a whole number, matching the assignment's example output. |
| Product ID format | Not restricted to `product-N`. Unknown IDs are a business outcome (422 `PRODUCTS_UNAVAILABLE`), not malformed input. IDs are URL-encoded before being sent upstream. |

### Warehouse API integration

- **Upstream data is validated:** every response is checked with zod. A malformed payload counts as a failed lookup,
  so it can never corrupt a route.
- **Timeout:** 5 s per call. Timeouts are not retried, because the upstream is already slow.
- **Retries:** up to 2, with exponential backoff and jitter, for network errors and 5xx responses only. 4xx
  responses, such as a bad API key, fail immediately.
- **Concurrency:** product lookups run in parallel, at most 10 at a time per order.
- **Caching:** lookups are cached for 60 s by default (configurable; `0` disables caching).
  - Results with positions and empty results (unknown products) are cached; failures never are.
  - The cache is **in-memory LRU** by default, or **Redis** when `REDIS_URL` is set. Redis is shared across
    instances and survives deploys.
  - Redis **fails open**: if it is down, the service keeps working and calls the API directly.
  - Concurrent lookups of the same product share one upstream call (request coalescing).

## Configuration

Environment variables are validated with zod at startup, and the process exits immediately with a readable error if
any are invalid. `.env` is loaded with Node's built-in `--env-file-if-exists`.

| Variable                      | Default                                                   | Description                                      |
| ----------------------------- | --------------------------------------------------------- | ------------------------------------------------ |
| `WAREHOUSE_API_KEY`           | **required**                                              | API key for the warehouse API (`x-api-key`)      |
| `WAREHOUSE_API_URL`           | `https://api.gymbeam.io/case-study-picking-optimization`  | Warehouse API base URL                           |
| `WAREHOUSE_TIMEOUT_MS`        | `5000`                                                    | Timeout per upstream call                        |
| `WAREHOUSE_MAX_RETRIES`       | `2`                                                       | Retries for network errors / 5xx                 |
| `WAREHOUSE_CONCURRENCY`       | `10`                                                      | Max parallel lookups per order                   |
| `WAREHOUSE_CACHE_TTL_MS`      | `60000`                                                   | Cache TTL; `0` disables caching                  |
| `WAREHOUSE_CACHE_MAX_ENTRIES` | `10000`                                                   | Max entries of the in-memory cache               |
| `REDIS_URL`                   | –                                                         | Use Redis for the cache, e.g. `redis://localhost:6379` |
| `MAX_PRODUCTS_PER_ORDER`      | `100`                                                     | Max products in one request                      |
| `NODE_ENV`                    | `development`                                             | `development` \| `production` \| `test`          |
| `HOST` / `PORT`               | `0.0.0.0` / `3000`                                        | Bind address                                     |
| `LOG_LEVEL`                   | `info`                                                    | `fatal` … `trace`, or `silent`                   |
| `CORS_ORIGINS`                | `*`                                                       | `*` or comma-separated allowlist                 |
| `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_BURST` | `100` / `20`                               | Per-IP rate limit, enforced by Nginx (`/health` is exempt) |
| `TRUST_PROXY`                 | `false`                                                   | `true`/`false` or number of proxy hops           |
| `SHUTDOWN_TIMEOUT_MS`         | `10000`                                                   | Max time to drain connections on SIGTERM         |

## Project structure

Code is organized **by feature**. Each module owns its routes, schemas and logic.

```
src/
  server.ts                     # entry point: HTTP listen, graceful shutdown
  app.ts                        # Express app (middleware + routes), no listen – used by tests
  container.ts                  # composition root: wires clients, cache and services from config
  config/env.ts                 # zod-validated environment
  modules/
    picking/
      picking.routes.ts         # POST /picking/optimize + OpenAPI registration
      picking.schemas.ts        # request/response zod schemas (validation + docs + types)
      picking.service.ts        # orchestration: lookups → availability → optimizer → response
      optimizer/                # the algorithm (pure): graph, exact solver, heuristic + local search, geometry
    warehouse/
      warehouse.types.ts        # ProductPosition schema, WarehouseClient interface, errors
      http-warehouse.client.ts  # REST client: timeout, retries, payload validation
      caching-warehouse.client.ts # decorator: caching + request coalescing
      positions-cache.ts        # in-memory LRU and Redis cache implementations
    health/                     # GET /health
  shared/                       # cross-cutting: logger, errors, middleware, OpenAPI, concurrency helper
tests/                          # app-level integration tests + test helpers (stub warehouse)
```

**Extending the service:**
- *A different distance model:* replace `calculateDistance` in `geometry.ts`.
- *A different data source:* implement `WarehouseClient`.
- *A different cache:* implement `PositionsCache`.
- *A new feature:* add a folder under `src/modules/`.

## Development

| Script                  | Purpose                                              |
| ----------------------- | ---------------------------------------------------- |
| `npm run dev`           | Run from sources with watch mode                     |
| `npm run build`         | Compile to `dist/`                                   |
| `npm start`             | Run the compiled server                              |
| `npm test`              | Run all tests                                        |
| `npm run test:coverage` | Tests with coverage report (`coverage/`)             |
| `npm run typecheck`     | Type-check sources and tests                         |
| `npm run lint` / `lint:fix` | ESLint (correctness + formatting, CRLF line endings) |

**Tests** (Vitest + supertest, no network access needed) live in `tests/` and drive the full HTTP flow against the
in-process app with a stub warehouse: the exact response shape, 422/502/504, and every validation rule.

**CI** (GitHub Actions) runs lint, typecheck, tests and the build, then starts the Docker Compose stack and
smoke-tests it through Nginx (validation, rate limiting, load balancing across instances).

## Technologies

### Runtime & language

| Technology | Version | Why |
| --- | --- | --- |
| [Node.js](https://nodejs.org) | 24 LTS | Current long-term-support runtime with built-in `fetch` and `--env-file` |
| [TypeScript](https://www.typescriptlang.org) | 6.x | Strict static typing for the domain model |
| ES Modules | – | Modern module system (`"type": "module"`, `NodeNext` resolution) |
| npm | 11.x | Package manager; `package-lock.json` for reproducible installs |

### Web framework & HTTP

| Technology | Version | Why |
| --- | --- | --- |
| [Express](https://expressjs.com) | 5.x | Widely known HTTP framework; v5 forwards async errors to the error handler natively |
| [helmet](https://helmetjs.github.io) | 8.x | Secure HTTP response headers |
| [cors](https://github.com/expressjs/cors) | 2.x | CORS with an env-driven allowlist |
| Native `fetch` | Node 24 | HTTP client for the warehouse API (no axios needed) |

### Validation, config & API docs

| Technology | Version | Why |
| --- | --- | --- |
| [zod](https://zod.dev) | 4.x | One schema for runtime validation, TypeScript types and API docs (env, requests, upstream responses) |
| [@asteasolutions/zod-to-openapi](https://github.com/asteasolutions/zod-to-openapi) | 9.x | Generates the OpenAPI 3.1 document from the zod schemas |
| [swagger-ui-express](https://github.com/scottie1984/swagger-ui-express) | 5.x | Interactive API docs at `/docs` |

### Caching

| Technology | Version | Why |
| --- | --- | --- |
| [lru-cache](https://github.com/isaacs/node-lru-cache) | 11.x | In-memory cache with TTL and a size cap (the default) |
| [ioredis](https://github.com/redis/ioredis) | 6.x | Redis client for the shared cache (when `REDIS_URL` is set) |
| [Redis](https://redis.io) | 7.4 | Shared, restart-proof cache in docker-compose |

### Logging

| Technology | Version | Why |
| --- | --- | --- |
| [pino](https://getpino.io) | 10.x | Fast structured JSON logging |
| [pino-http](https://github.com/pinojs/pino-http) | 11.x | Access logs with request IDs (`x-request-id`) |
| [pino-pretty](https://github.com/pinojs/pino-pretty) | 13.x | Readable logs in development only |

### Testing

| Technology | Version | Why |
| --- | --- | --- |
| [Vitest](https://vitest.dev) | 5.x | Fast test runner with native TypeScript/ESM support |
| [@vitest/coverage-v8](https://vitest.dev/guide/coverage) | 5.x | Code coverage |
| [supertest](https://github.com/ladjs/supertest) | 7.x | HTTP tests against the in-process app |

### Code quality & tooling

| Technology | Version | Why |
| --- | --- | --- |
| [ESLint](https://eslint.org) | 10.x | Linting (flat config) |
| [typescript-eslint](https://typescript-eslint.io) | 8.x | Type-aware rules (`strictTypeChecked` + `stylisticTypeChecked`) |
| [@stylistic/eslint-plugin](https://eslint.style) | 6.x | Formatting enforced by ESLint (no Prettier), including CRLF line endings |
| [tsx](https://tsx.is) | 4.x | Runs TypeScript directly in development with watch mode |
| EditorConfig + `.gitattributes` | – | Consistent editor settings and line endings (CRLF) |

### Infrastructure & CI

| Technology | Why |
| --- | --- |
| [Docker](https://www.docker.com) | Multi-stage `node:24-alpine` image that runs as a non-root user and has a `HEALTHCHECK` |
| [Docker Compose](https://docs.docker.com/compose/) | Nginx, 3 API instances and Redis with one command |
| [Nginx](https://nginx.org) | Reverse proxy and round-robin load balancer; per-IP rate limiting and body size limit |
| [GitHub Actions](https://github.com/features/actions) | CI: lint, typecheck, tests, build and a Docker Compose smoke test through Nginx |
