# Architecture

## Request flow: `POST /picking/optimize`

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant M as Middleware
    participant R as Picking router
    participant S as PickingService
    participant W as CachingWarehouseClient
    participant H as HttpWarehouseClient
    participant G as GymBeam API
    participant O as Optimizer

    C->>M: POST /picking/optimize (JSON) via Nginx
    M->>M: Nginx: rate limit, body size, request ID
    M->>M: App: request log, security headers, CORS, JSON body (100 KB)
    M->>R: request
    R->>R: validate body with zod (400 on failure)
    R->>S: optimize(order)
    par one lookup per product, all at once
        S->>W: getProductPositions(productId)
        alt in the in-memory LRU cache (60 s)
            W-->>S: positions
        else already being fetched for another request
            W-->>S: shares that lookup
        else not cached
            W->>H: getProductPositions(productId)
            H->>G: GET /products/{id}/positions (x-api-key, 5 s timeout, max 20 calls at once)
            G-->>H: positions JSON (retried on network error, 5xx, 429)
            H-->>W: positions validated with zod
            W-->>S: positions (cached, errors are not)
        end
    end
    S->>S: keep in-stock positions of the requested product, else 422 / 502 / 504
    S->>O: optimizePickingRoute(start, tasks)
    O-->>S: stops + distance (exact or heuristic)
    S-->>R: { distance (2 decimals), pickingOrder }
    R-->>C: 200 JSON
```

## Components

| Component | File | Job |
| --- | --- | --- |
| Startup | `src/server.ts` | Starts the HTTP server, keep-alive timeouts, graceful shutdown |
| Wiring | `src/container.ts` | Creates the warehouse clients and `PickingService` from `Env` |
| Express app | `src/app.ts` | Middleware, routers, browser page from `public/`, 404 and error handlers |
| Picking endpoint | `src/modules/picking/picking.routes.ts`, `picking.schemas.ts` | Request validation, OpenAPI registration |
| Picking service | `src/modules/picking/picking.service.ts` | Looks up positions, turns failures into 422 / 502 / 504, runs the optimizer |
| Optimizer | `src/modules/picking/optimizer/` | Chooses positions and order ([algorithm.md](algorithm.md)) |
| Warehouse clients | `src/modules/warehouse/` | `HttpWarehouseClient` (fetch, timeout, retries, limit) wrapped by `CachingWarehouseClient` (cache, shared lookups) |
| Shared | `src/shared/` | `CONSTANTS`, messages, `AppError`, concurrency limiter, logger, middleware, OpenAPI docs |
| Reverse proxy | `deploy/nginx/templates/default.conf.template` | Rate limit, body size, request ID, JSON error pages (Docker only) |

## Technologies

| Area | Technologies |
| --- | --- |
| Runtime and language | Node.js 24, TypeScript 6, ES modules |
| HTTP | Express 5, helmet, cors, native `fetch` for the warehouse API |
| Validation and API docs | zod 4, zod-to-openapi (OpenAPI 3.1), swagger-ui-express |
| Caching | lru-cache (in memory) |
| Logging | pino, pino-http, pino-pretty (development only) |
| Reverse proxy | Nginx 1.28 (rate limiting, body size limit) |
| Containers | Docker (multi-stage `node:24-alpine` image), Docker Compose (Nginx and the API) |
| Testing | Vitest, supertest |
| Code quality | ESLint with typescript-eslint and @stylistic, tsx |
| CI | GitHub Actions |
