# Picking Optimization API

HTTP service that finds the shortest path for picking a warehouse order. It fetches product positions from the
GymBeam warehouse API, chooses **which position** each product is picked from and **in which order**, and returns the
total distance and the pick order.

Built with Node.js 24, TypeScript and Express 5.

## Quick start

Requires **Node.js 24+** and npm.

> [!IMPORTANT]
> **Using VS Code?** Open `picking-optimization.code-workspace` (**File → Open Workspace from File…**), not just the
> folder, and install the recommended extensions it offers. Only the workspace applies the project settings: CRLF,
> ESLint fixes on save, no Prettier and the project's TypeScript version.

```bash
npm install
cp .env.example .env    # set WAREHOUSE_API_KEY
npm run dev
```

- **<http://localhost:3000>**: page that optimizes a demo order on load; enter your own products to try others
- **<http://localhost:3000/docs>**: interactive API docs (Swagger UI)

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
- `startingPosition`: `x`, `y`, `z` of the worker (`z` is the floor: 0, 100, 200, …), each between
  −1,000,000 and 1,000,000.
- `distance`: path length from the start to the last pick, rounded to 2 decimals.
- `pickingOrder`: one position per product, in the order to visit them.

Errors have one format, `{ "error": { "code", "message", "requestId", "details" } }`; `details` is only set for
validation errors:

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` / `INVALID_JSON` | Invalid request body |
| 404 | `NOT_FOUND` | Unknown route |
| 413 | `PAYLOAD_TOO_LARGE` | Request body larger than 100 KB |
| 422 | `PRODUCTS_UNAVAILABLE` | A product is not found or out of stock; the message lists them |
| 429 | `TOO_MANY_REQUESTS` | Rate limit exceeded (Nginx) |
| 500 | `INTERNAL_SERVER_ERROR` | Unexpected error in the service |
| 502 | `WAREHOUSE_UNAVAILABLE` | The warehouse API failed (after retries) |
| 503 | `SERVICE_UNAVAILABLE` | The API is not reachable behind Nginx (Docker only) |
| 504 | `WAREHOUSE_TIMEOUT` | The warehouse API timed out |

A failed warehouse lookup takes precedence over 422, because the order may still be valid on retry.

Other endpoints: `GET /` (browser page), `GET /health`, `GET /docs`, `GET /openapi.json`.

## How it works

Visiting one position of every product in the shortest order is the Generalized Travelling Salesman Problem, which is
NP-hard. The service uses two algorithms:

- **Exact (Held–Karp dynamic programming)** for orders up to about 14–18 products. The route is provably the
  shortest, and the slowest case takes about 0.35 s.
- **Heuristic (multi-start local search)** for larger orders: 100 products take about 0.25 s with 4 positions per
  product and 0.6 s with 8. The route is near-optimal: it matched the shortest route in about 98 % of test orders
  and was at most about 5 % longer.

Details: [docs/algorithm.md](docs/algorithm.md).

Assumptions:

- Distance is the straight-line 3D distance between positions; the path ends at the last pick.
- Each product is picked once, from a position with stock. Duplicate product IDs are rejected.
- A product is "not found" when the warehouse returns no positions for it. Any other warehouse error, including
  404, is a failed lookup (502).
- Positions are cached for 60 s. Warehouse calls time out after 5 s and are retried up to 2 times on network errors,
  5xx and 429 (rate limited) responses, with exponential backoff or the `Retry-After` header, capped at 1 s.
- At most 20 warehouse calls are in flight at once across all requests; the rest wait in a queue.
- The service runs as one instance. The optimizer runs on the main thread, so a large order keeps it busy for up to
  about 0.6 s, and other requests wait.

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

Fixed limits (max products, coordinate range, timeouts, retries, cache size) are in `src/shared/constants.ts`.

## Development

| Script | Purpose |
| --- | --- |
| `npm run dev` | Run with watch mode |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled server |
| `npm test` / `npm run test:coverage` | All tests (no network needed) / with coverage |
| `npm run typecheck` | Type-check |
| `npm run lint` / `npm run lint:fix` | Lint and formatting / fix what can be fixed |

CI (GitHub Actions) runs lint, typecheck, tests and build, then starts the Docker stack and smoke-tests it.

```text
src/
  server.ts, app.ts, container.ts   # startup, Express app, wiring
  config/env.ts                     # validated environment
  modules/health/                   # GET /health
  modules/picking/                  # endpoint, service, optimizer/
  modules/warehouse/                # GymBeam API client (retries) and cache
  shared/                           # constants, messages, errors, concurrency limit, middleware, OpenAPI
public/                             # browser page
tests/                              # optimizer, validation, endpoint and middleware tests
deploy/nginx/                       # reverse proxy config (Docker)
docs/                               # architecture, algorithm, extending
picking-optimization.code-workspace # VS Code settings and recommended extensions
```

More: [docs/architecture.md](docs/architecture.md) (request flow, components, technologies),
[docs/extending.md](docs/extending.md) (where to make changes), [CONTRIBUTING.md](CONTRIBUTING.md) (conventions).
