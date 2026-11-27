# Picking Optimization API

HTTP service that finds the shortest path for picking a warehouse order. It fetches product positions from the
GymBeam warehouse API, chooses **which position** each product is picked from and **in which order**, and returns the
total distance and the pick order.

Built with Node.js 24, TypeScript and Express 5.

## Quick start

Requires **Node.js 24+** and npm.

```bash
npm install
cp .env.example .env    # set WAREHOUSE_API_KEY
npm run dev
```

- **http://localhost:3000**: page that optimizes a demo order on load; enter your own products to try others
- **http://localhost:3000/docs**: interactive API docs (Swagger UI)

With Docker (Nginx in front of the API, on the same port 3000):

```bash
cp .env.example .env    # set WAREHOUSE_API_KEY
docker compose up --build
```

## API

### `POST /picking/optimize`

```bash
curl -X POST http://localhost:3000/picking/optimize \
  -H "content-type: application/json" \
  -d '{"products":["product-1","product-2"],"startingPosition":{"x":0,"y":0,"z":0}}'
```

```json
{
  "distance": 14.16,
  "pickingOrder": [
    { "productId": "product-1", "positionId": "position-31" },
    { "productId": "product-2", "positionId": "position-241" }
  ]
}
```

- `products`: 1–100 unique product IDs.
- `startingPosition`: `x`, `y`, `z` of the worker (`z` is the floor: 0, 100, 200, …), each between −1,000,000 and 1,000,000.
- `distance`: path length from the start to the last pick, rounded to 2 decimals.
- `pickingOrder`: one position per product, in the order to visit them.

Errors have one format, `{ "error": { "code", "message", "requestId" } }`:

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` / `INVALID_JSON` | Invalid request body |
| 422 | `PRODUCTS_UNAVAILABLE` | A product is not found or out of stock; the message lists them |
| 429 | `TOO_MANY_REQUESTS` | Rate limit exceeded (Nginx) |
| 502 | `WAREHOUSE_UNAVAILABLE` | The warehouse API failed (after retries) |
| 504 | `WAREHOUSE_TIMEOUT` | The warehouse API timed out |

A failed warehouse lookup takes precedence over 422, because the order may still be valid on retry.

Other endpoints: `GET /health`, `GET /docs`, `GET /openapi.json`.

## How it works

Visiting one position of every product in the shortest order is the Generalized Travelling Salesman Problem, which is
NP-hard. The service uses two algorithms:

- **Exact (Held–Karp dynamic programming)** for orders up to about 14–18 products. The route is provably the
  shortest, and the slowest case takes about 0.75 s.
- **Heuristic (multi-start local search)** for larger orders, up to 100 products in about 0.5 s. The route is
  near-optimal: in tests it matched the shortest route in about 98 % of orders.

Details: [docs/algorithm.md](docs/algorithm.md).

Assumptions:

- Distance is the straight-line 3D distance between positions; the path ends at the last pick.
- Each product is picked once, from a position with stock. Duplicate product IDs are rejected.
- A product is "not found" when the warehouse returns no positions for it. Any other warehouse error, including
  404, is a failed lookup (502).
- Positions are cached for 60 s. Warehouse calls time out after 5 s and are retried up to 2 times on network errors,
  5xx and 429 (rate limited) responses, with exponential backoff or the `Retry-After` header, capped at 1 s.
- At most 20 warehouse calls are in flight at once across all requests; the rest wait in a queue.
- The service runs as one instance. A large order keeps it busy for up to about 1 s, and other requests wait.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `WAREHOUSE_API_KEY` | **required** | API key for the warehouse API |
| `WAREHOUSE_API_URL` | GymBeam warehouse API URL | Warehouse API base URL |
| `WAREHOUSE_CACHE_TTL_MS` | `60000` | Position cache lifetime; `0` disables it |
| `NODE_ENV` | `development` | `development`, `production` or `test` |
| `HOST` / `PORT` | `0.0.0.0` / `3000` | Listen address |
| `LOG_LEVEL` | `info` | `fatal` … `trace`, or `silent` |
| `CORS_ORIGINS` | `*` | `*` or a comma-separated list of origins |
| `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_BURST` | `100` / `20` | Per-IP rate limit in Nginx (Docker only) |

Fixed limits (max products, timeouts, retries, cache size) are in `src/shared/constants.ts`.

## Development

| Script | Purpose |
| --- | --- |
| `npm run dev` | Run with watch mode |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled server |
| `npm test` | All tests (no network needed) |
| `npm run typecheck` | Type-check |
| `npm run lint` | Lint and formatting |

```
src/
  server.ts, app.ts, container.ts   # startup, Express app, wiring
  config/env.ts                     # validated environment
  modules/picking/                  # endpoint, service, optimizer/
  modules/warehouse/                # GymBeam API client (retries, concurrency limit) and cache
  shared/                           # constants, messages, errors, middleware, OpenAPI
public/                             # browser page
tests/                              # optimizer, validation, endpoint and middleware tests
```

More: [docs/architecture.md](docs/architecture.md) (request flow, technologies),
[docs/extending.md](docs/extending.md) (where to make changes), [CONTRIBUTING.md](CONTRIBUTING.md) (conventions).
