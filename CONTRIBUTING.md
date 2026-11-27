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

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Run from sources with watch mode and pretty logs |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled server |
| `npm test` / `npm run test:coverage` | Integration tests in `tests/` (no network needed) |
| `npm run typecheck` | Type-check sources, tests and scripts |
| `npm run lint` / `npm run lint:fix` | ESLint: correctness and formatting |
| `npm run bench` | Optimizer speed and route-length benchmark |

## Before you open a change

1. `npm run lint`
2. `npm run typecheck`
3. `npm test`
4. `npm run bench` if anything under `src/modules/picking/optimizer/` changed (see [Performance](#performance))
5. Update `docs/` if behaviour, configuration or structure changed

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `feat:`, `fix:`, `refactor:`,
`docs:`, `chore:`.

## Code conventions

### No comments; names explain the code

The code has no comments. Instead:

- Name functions after what they do (`toPickTasks`, `switchToCloserPositions`, `forceExitAfterTimeout`) and extract a
  helper when a block needs explaining.
- Put the *why* behind a design into `docs/` or the README.
- Lint and TypeScript directives (`eslint-disable`, `@ts-expect-error`) are the only allowed comments, and should be
  rare.

### Constants and messages

- Numbers, route paths, HTTP statuses and error codes go into the single `CONSTANTS` object in
  `src/shared/constants.ts`. It is flat: each key starts with its area (`ROUTE_`, `HTTP_STATUS_`, `ERROR_CODE_`,
  `WAREHOUSE_`, `REDIS_`, `OPTIMIZER_`, ...), e.g. `CONSTANTS.HTTP_STATUS_BAD_GATEWAY`. The `HttpStatus` and
  `ErrorCode` types are derived from the `HTTP_STATUS_` and `ERROR_CODE_` keys, so a new key is picked up
  automatically.
- Texts go into `src/shared/messages.ts`: `API_MESSAGES` (returned to clients), `ERROR_MESSAGES` (internal errors,
  only logged) and `LOG_MESSAGES` (log lines). Texts with values are functions, e.g.
  `API_MESSAGES.routeNotFound(method, path)`.
- Every export is one flat object: `export const NAME = Object.freeze({ KEY: value } as const);`. Constant keys are
  `SCREAMING_CASE`, message keys `camelCase`. No nesting.
- `@typescript-eslint/no-magic-numbers` reports stray numbers. `0`, `1` and `-1` are allowed. Env defaults in
  `src/config/env.ts`, `tests/` and `scripts/` are exempt.
- Not extracted: OpenAPI summaries and descriptions (they stay next to their schema), values that are part of a type
  (`'exact' | 'heuristic'`) and framework values (`'SIGTERM'`, `'application/json'`).

### Structure

- Code is grouped **by feature** under `src/modules/<feature>/`: `*.routes.ts` (HTTP + OpenAPI registration),
  `*.schemas.ts` (zod), `*.service.ts` (logic without Express), plus feature-specific files.
- One job per file. When a file mixes concerns, split it (as `optimizer/` is split into graph, solvers and local
  search).
- Concrete implementations are created only in `src/container.ts`; other code depends on interfaces such as
  `WarehouseClient` and `PositionsCache`.
- Configuration is passed in (`Env`, `logger`) rather than imported deep inside modules.

### Types and validation

- Every external input is validated with zod: environment, request bodies and upstream responses.
- Types are inferred from schemas (`z.infer`) instead of being written twice.
- Errors returned to clients are `AppError`s with an `HTTP_STATUS_*` status and an `ERROR_CODE_*` code from `CONSTANTS`; the
  compiler rejects anything else.

### Formatting

- ESLint formats the code (no Prettier): 2-space indent, single quotes, semicolons, max line length 120.
- Line endings are **CRLF** (enforced by ESLint, `.editorconfig` and `.gitattributes`). `*.sh` files stay LF.

## Tests

Tests are integration tests in `tests/`. They run the real Express app in-process against a stub warehouse
(`tests/helpers.ts`), so they need no network. Add a test there for every new endpoint and every new error case.

## Performance

Route quality and speed are requirements.
For any change under `src/modules/picking/optimizer/`:

1. Run `npm run bench` on the current code and keep the output.
2. Make the change and run it again (twice, timings vary by a few percent).
3. The **total distance** column must be identical unless the change is meant to alter routes. The **median ms**
   column must not get worse beyond noise.

Keep the typed-array data layout. Helpers in hot loops are fine as long as the benchmark confirms it; avoid reading
arrays out of bounds (`route[-1]`), which makes V8 deoptimize.

## Documentation

| File | Contents |
| --- | --- |
| `README.md` | What the service does, quick start, API summary |
| `docs/architecture.md` | Request flow and technologies |
| `docs/algorithm.md` | How the route is optimized and how the two algorithms compare |
| `docs/extending.md` | Where to make the most likely changes |
| `deploy/nginx/templates/default.conf.template` | Reverse proxy and load balancer config |

Mermaid diagrams in Markdown render on GitHub; keep them small.
