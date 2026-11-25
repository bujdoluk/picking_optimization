# Picking Optimization API

Node.js service for optimizing product picking in a warehouse. Built as part of an interview case study.

> **Status:** foundation only. The service exposes a Hello World endpoint plus production plumbing
> (config, logging, security, docs, health, Docker, CI). Picking optimization features follow.

## Quick start

Requires **Node.js 24+** (see `.nvmrc`) and npm.

```bash
npm install
cp .env.example .env     # optional – every variable has a sensible default
npm run dev              # http://localhost:3000 with hot reload and pretty logs
```

Or with Docker:

```bash
docker compose up --build    # http://localhost:3000
```

## Endpoints

| Method | Path            | Description                                        |
| ------ | --------------- | -------------------------------------------------- |
| GET    | `/`             | Hello World → `{"message":"Hello World"}`          |
| GET    | `/health`       | Liveness probe → `{"status":"ok","uptime":12.3}`   |
| GET    | `/docs`         | Swagger UI (interactive API documentation)         |
| GET    | `/openapi.json` | OpenAPI 3.1 document generated from zod schemas    |

All errors share one shape:

```json
{ "error": { "code": "NOT_FOUND", "message": "Route GET /x not found", "requestId": "…" } }
```

Every response carries an `x-request-id` header (an incoming valid one is reused) that matches the
`req.id` field in the logs.

## Scripts

| Script                  | Purpose                                                   |
| ----------------------- | --------------------------------------------------------- |
| `npm run dev`           | Run from TypeScript sources with watch mode (`tsx`)       |
| `npm run build`         | Compile `src/` → `dist/` with `tsc`                       |
| `npm start`             | Run the compiled server (`node dist/server.js`)           |
| `npm run typecheck`     | Type-check everything, including tests                    |
| `npm run lint`          | ESLint (correctness + formatting)                         |
| `npm run lint:fix`      | Auto-fix lint and formatting issues                       |
| `npm test`              | Run all tests once                                        |
| `npm run test:watch`    | Tests in watch mode                                       |
| `npm run test:coverage` | Tests with a coverage report (`coverage/`)                |

## Configuration

Environment variables are validated with zod at startup. Invalid values stop the process immediately
with a readable error (fail fast). `.env` is loaded with Node's built-in `--env-file-if-exists`, so `dotenv` isn't needed.

| Variable               | Default       | Description                                                    |
| ---------------------- | ------------- | -------------------------------------------------------------- |
| `NODE_ENV`             | `development` | `development` \| `production` \| `test`                        |
| `HOST`                 | `0.0.0.0`     | Interface to bind                                              |
| `PORT`                 | `3000`        | HTTP port                                                      |
| `LOG_LEVEL`            | `info`        | `fatal` … `trace`, or `silent`                                 |
| `CORS_ORIGINS`         | `*`           | `*` or comma-separated allowlist of origins                    |
| `RATE_LIMIT_WINDOW_MS` | `60000`       | Rate-limit window length                                       |
| `RATE_LIMIT_MAX`       | `100`         | Max requests per IP per window (`/health` is exempt)           |
| `TRUST_PROXY`          | `false`       | `true`/`false` or number of proxy hops (for real client IPs)   |
| `SHUTDOWN_TIMEOUT_MS`  | `10000`       | Max time to drain connections on SIGTERM before forced exit    |

## Project structure

Code is organized **by feature** (`modules/`), not by technical layer. Each feature owns its routes, zod
schemas and tests. Code shared across features lives in `shared/`.

```
src/
  app.ts                    # builds the Express app (no listen) – imported by tests
  server.ts                 # HTTP listen, graceful shutdown, process-level error handlers
  config/
    env.ts                  # zod-validated environment config
  shared/                   # cross-cutting, no business logic
    logger.ts               # pino logger
    errors.ts               # AppError + ErrorResponse schema
    middleware/             # request logger, rate limiter, 404 + central error handler
    openapi/                # OpenAPI registry, /openapi.json and /docs
  modules/
    hello/                  # hello.routes.ts, hello.schemas.ts, hello.test.ts
    health/                 # health.routes.ts, health.schemas.ts, health.test.ts
tests/
  app.test.ts               # cross-cutting integration tests (errors, security, CORS, rate limit, docs)
```

New features go in `src/modules/<feature>/`, for example `picking.routes.ts`, `picking.schemas.ts`, a framework-free
`picking.service.ts` holding the optimization algorithm, and its tests.

## Production-readiness features

- **Fail-fast config:** zod-validated env vars with typed access.
- **Structured logging:** JSON logs from pino, with a request ID on every line. Logs are pretty-printed only in development.
- **Request IDs:** an `x-request-id` header is generated or propagated for log correlation.
- **Security headers:** helmet sets CSP, HSTS, nosniff, frameguard and more, and `x-powered-by` is disabled.
- **CORS:** an allowlist configured through env.
- **Rate limiting:** per IP, with IETF `RateLimit` headers. `/health` is exempt.
- **Central error handling:** one consistent error format, and stack traces are never leaked to clients.
- **Graceful shutdown:** on SIGTERM/SIGINT the server stops accepting connections and drains in-flight requests, with a forced-exit timeout.
- **Health endpoint:** used by the Docker `HEALTHCHECK` and orchestrators.
- **API docs:** the OpenAPI 3.1 document is generated from the same zod schemas the code uses, so it can't drift.
- **Container:** multi-stage build on `node:24-alpine` that ships only production dependencies, runs as the non-root `node` user and has a built-in healthcheck.
- **CI:** GitHub Actions runs lint, typecheck, tests with coverage and the build, then builds the Docker image and smoke-tests it.

## Technologies

### Runtime & language

| Technology | Version | Why |
| --- | --- | --- |
| [Node.js](https://nodejs.org) | 24 LTS | Current long-term-support runtime |
| [TypeScript](https://www.typescriptlang.org) | 6.x | Static typing in strict mode for the domain model |
| ES Modules | – | Modern module system (`"type": "module"`, `NodeNext` resolution) |
| npm | 11.x | Package manager; `package-lock.json` gives reproducible installs |

### Web framework & HTTP

| Technology | Version | Why |
| --- | --- | --- |
| [Express](https://expressjs.com) | 5.x | Widely known HTTP framework. v5 forwards async errors to the error handler natively |
| [helmet](https://helmetjs.github.io) | 8.x | Secure HTTP response headers |
| [cors](https://github.com/expressjs/cors) | 2.x | Cross-Origin Resource Sharing with an env-driven allowlist |
| [express-rate-limit](https://github.com/express-rate-limit/express-rate-limit) | 8.x | Per-IP rate limiting |

### Validation, config & API docs

| Technology | Version | Why |
| --- | --- | --- |
| [zod](https://zod.dev) | 4.x | Schema validation for env config and (later) request payloads, with inferred TS types |
| [@asteasolutions/zod-to-openapi](https://github.com/asteasolutions/zod-to-openapi) | 9.x | Generates the OpenAPI 3.1 spec from zod schemas |
| [swagger-ui-express](https://github.com/scottie1984/swagger-ui-express) | 5.x | Interactive API docs at `/docs` |

### Logging

| Technology | Version | Why |
| --- | --- | --- |
| [pino](https://getpino.io) | 10.x | Fast structured JSON logger |
| [pino-http](https://github.com/pinojs/pino-http) | 11.x | Request/response access logging with request IDs |
| [pino-pretty](https://github.com/pinojs/pino-pretty) | 13.x | Human-readable logs in development only (dev dependency) |

### Testing

| Technology | Version | Why |
| --- | --- | --- |
| [Vitest](https://vitest.dev) | 5.x | Fast test runner with native TypeScript/ESM support |
| [@vitest/coverage-v8](https://vitest.dev/guide/coverage) | 5.x | Code coverage through V8 |
| [supertest](https://github.com/ladjs/supertest) | 7.x | HTTP assertions against the in-process app (no port needed) |

### Code quality & tooling

| Technology | Version | Why |
| --- | --- | --- |
| [ESLint](https://eslint.org) | 10.x | Linting with flat config |
| [typescript-eslint](https://typescript-eslint.io) | 8.x | Type-aware rules (`strictTypeChecked` + `stylisticTypeChecked`) |
| [@stylistic/eslint-plugin](https://eslint.style) | 6.x | Code formatting enforced by ESLint (no Prettier) |
| [tsx](https://tsx.is) | 4.x | Runs TypeScript directly in dev with watch mode |
| EditorConfig | – | Consistent editor settings (indent, line endings) |

### Infrastructure & CI

| Technology | Why |
| --- | --- |
| [Docker](https://www.docker.com) | Multi-stage `node:24-alpine` image that runs as a non-root user and has a `HEALTHCHECK` |
| [Docker Compose](https://docs.docker.com/compose/) | Run the service locally with one command |
| [GitHub Actions](https://github.com/features/actions) | CI that runs lint, typecheck, tests, the build, and a Docker build with a smoke test |
