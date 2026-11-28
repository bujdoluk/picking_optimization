# Contributing

How to set up the project, the conventions the code follows, and the checks every change must pass. For the big
picture read [docs/architecture.md](docs/architecture.md); for where to make a specific change read
[docs/extending.md](docs/extending.md).

## Setup

Requires Node.js 24 (see `.nvmrc`).

```bash
npm install
cp .env.example .env    # set WAREHOUSE_API_KEY
npm run dev
```

In VS Code, always open `picking-optimization.code-workspace`, not just the folder, and install the recommended
extensions it offers. Its settings match the conventions below: CRLF, 2 spaces, the 120 character ruler, ESLint fixes
on save and the TypeScript version from `node_modules`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Run from sources with watch mode and pretty logs |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled server |
| `npm test` / `npm run test:coverage` | All tests in `tests/` (no network needed) |
| `npm run typecheck` | Type-check sources and tests |
| `npm run lint` / `npm run lint:fix` | ESLint: correctness and formatting |

## Before you open a change

1. `npm run lint`
2. `npm run typecheck`
3. `npm test`
4. Update `docs/` if behaviour, configuration or structure changed

CI (`.github/workflows/ci.yml`) runs the same checks plus `npm run build`, then starts the Docker Compose stack
and smoke-tests it through Nginx: health, a 400 from the API and a 429 from the rate limit. It never calls the
warehouse API.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `refactor:`,
`docs:`, `chore:`.

## Code conventions

### No comments; names explain the code

The code has no comments, with one exception (below). Instead:

- Name functions after what they do (`toPickTasks`, `switchToCloserPositions`, `forceExitAfterTimeout`) and extract a
  helper when a block needs explaining.
- Put the *why* behind a design into `docs/` or the README.
- Lint and TypeScript directives (`eslint-disable`, `@ts-expect-error`) are allowed, and should be rare.
- **Exception: the optimizer** (`src/modules/picking/optimizer/`). Algorithms cannot be explained by names alone, so
  each file starts with a doc comment (idea and complexity, 3–5 lines) and exported functions and methods have a
  one-line doc comment. No line-by-line comments there either.

### Constants and messages

- Numbers, route paths, HTTP statuses and error codes go into the single `CONSTANTS` object in
  `src/shared/constants.ts`. It is flat: each key starts with its area (`ROUTE_`, `HTTP_STATUS_`, `ERROR_CODE_`,
  `WAREHOUSE_`, `OPTIMIZER_`, ...), e.g. `CONSTANTS.HTTP_STATUS_BAD_GATEWAY`. The `HttpStatus` and
  `ErrorCode` types are derived from the `HTTP_STATUS_` and `ERROR_CODE_` keys, so a new key is picked up
  automatically.
- Texts go into `src/shared/messages.ts`: `API_MESSAGES` (returned to clients), `ERROR_MESSAGES` (internal errors,
  only logged) and `LOG_MESSAGES` (log lines). Texts with values are functions, e.g.
  `API_MESSAGES.routeNotFound(method, path)`.
- Every export is one flat object: `export const NAME = Object.freeze({ KEY: value } as const);`. Constant keys are
  `SCREAMING_CASE`, message keys `camelCase`. No nesting.
- `@typescript-eslint/no-magic-numbers` reports stray numbers. `0`, `1` and `-1` are allowed. Env defaults in
  `src/config/env.ts` and `tests/` are exempt.
- Not extracted: OpenAPI summaries and descriptions (they stay next to their schema), values that are part of a type
  (`'exact' | 'heuristic'`) and framework values (`'SIGTERM'`, `'application/json'`).

### Structure

- Code is grouped **by feature** under `src/modules/<feature>/`: `*.routes.ts` (HTTP + OpenAPI registration),
  `*.schemas.ts` (zod), `*.service.ts` (logic without Express), plus feature-specific files.
- One job per file. When a file mixes concerns, split it (as `optimizer/` is split into graph, solvers and local
  search).
- Concrete implementations are created only in `src/container.ts`; other code depends on interfaces such as
  `WarehouseClient`.
- Deployment configuration (`Env`) and the logger are passed in from `src/container.ts`; fixed values are read from
  `CONSTANTS` where they are used.

### Types and validation

- Every external input is validated with zod: environment, request bodies and upstream responses.
- Types are inferred from schemas (`z.infer`) instead of being written twice.
- Exported functions declare their return type (ESLint `explicit-module-boundary-types`). Prefer type guards to
  `as` casts.
- Errors returned to clients are `AppError`s with an `HTTP_STATUS_*` status and an `ERROR_CODE_*` code from
  `CONSTANTS`; the compiler rejects anything else.

### Formatting

- ESLint formats the code (no Prettier): 2-space indent, single quotes, semicolons, max line length 120.
- Line endings are **CRLF** (enforced by ESLint, `.editorconfig` and `.gitattributes`). Files in
  `deploy/nginx/` and `*.sh` files stay LF, because they run in Linux containers.

## Tests

Tests live in `tests/` and need no network:

| File | What it covers | Add a test here for |
| --- | --- | --- |
| `optimizer.test.ts` | The optimizer called directly: small cases with known answers, solver choice at the `CONSTANTS` limits, the exact solver against trying every route, valid and near-optimal heuristic routes | Every optimizer change |
| `validation.test.ts` | Invalid request bodies (400, no warehouse call), values at the limits, duplicates, the 413 body limit | Every validation rule |
| `picking.test.ts` | The response shape, 422 / 502 / 504, the HTTP warehouse client (429 retries, concurrency limit, 404, body timeouts, invalid positions) | Service and warehouse behaviour |
| `app.test.ts` | 404, invalid JSON, security headers, request ID, CORS, OpenAPI and Swagger UI | Middleware and new endpoints |
| `error-handler.test.ts` | How HTTP errors become error responses | New error mappings |

All HTTP tests run the real Express app in-process against a stub warehouse (`tests/helpers.ts`). Random optimizer
inputs use a fixed seed, so a failure always reproduces. Run one file with `npx vitest run tests/<file>`.

## Performance

Route quality and speed are requirements. In `src/modules/picking/optimizer/` keep the typed-array data layout and
avoid reading arrays out of bounds (`route[-1]`), which makes V8 deoptimize.

## Documentation

| File | Contents |
| --- | --- |
| `README.md` | What the service does, quick start, API summary |
| `docs/architecture.md` | Request flow, components and technologies |
| `docs/algorithm.md` | How the route is optimized and how the two algorithms compare |
| `docs/extending.md` | Where to make the most likely changes |
| `deploy/nginx/templates/default.conf.template` | Reverse proxy config |

Mermaid diagrams in Markdown render on GitHub; keep them small.
