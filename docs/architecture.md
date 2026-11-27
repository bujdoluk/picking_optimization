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
    participant K as Cache (LRU / Redis)
    participant G as GymBeam API
    participant O as Optimizer

    C->>M: POST /picking/optimize (JSON) via Nginx
    M->>M: Nginx: rate limit, body size, request ID, pick next instance (round-robin)
    M->>M: App: security headers, CORS, JSON body
    M->>R: request
    R->>R: validate body with zod (400 on failure)
    R->>S: optimize(order)
    par one lookup per product, max 10 at a time
        S->>W: getProductPositions(productId)
        W->>K: get(productId)
        alt cache hit
            K-->>W: positions
        else cache miss
            W->>G: GET /products/{id}/positions (x-api-key)
            G-->>W: positions JSON
            W->>K: set(productId, positions)
        end
        W-->>S: positions
    end
    S->>S: check: every product in stock, else 422 / 502 / 504
    S->>O: optimizePickingRoute(start, tasks)
    O-->>S: stops + distance
    S-->>R: { distance, pickingOrder }
    R-->>C: 200 JSON
```

## Technologies

| Area | Technologies |
| --- | --- |
| Runtime and language | Node.js 24, TypeScript 6, ES modules |
| HTTP | Express 5, helmet, cors, native `fetch` for the warehouse API |
| Validation and API docs | zod 4, zod-to-openapi (OpenAPI 3.1), swagger-ui-express |
| Caching | lru-cache (in memory), Redis 7.4 with ioredis (shared between instances) |
| Logging | pino, pino-http, pino-pretty (development only) |
| Reverse proxy and load balancing | Nginx 1.28 (round-robin, rate limiting, body size limit) |
| Containers | Docker (multi-stage `node:24-alpine` image), Docker Compose (Nginx, 3 API instances, Redis) |
| Testing | Vitest, supertest |
| Code quality | ESLint with typescript-eslint and @stylistic, tsx |
| CI | GitHub Actions |
