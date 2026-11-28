# Picking Optimization API

Express 5 + TypeScript service. `POST /picking/optimize` takes an order and returns the shortest picking route,
using product positions from the GymBeam warehouse API.

Conventions and workflow: @CONTRIBUTING.md

## Commands

- `npm run dev`: run with watch mode (needs `.env` with `WAREHOUSE_API_KEY`)
- `npm run lint` / `npm run lint:fix`
- `npm run typecheck`
- `npm test` (all tests, no network) / `npx vitest run tests/<file>` (one file)
- `npm run build`
- `docker compose up --build`: Nginx + API on <http://localhost:3000>

After every change run `npm run lint`, `npm run typecheck` and `npm test`.

## Rules

- The success response is exactly `{ distance, pickingOrder }`, with `distance` rounded to 2 decimals. Never add
  fields.
- A product that is not found (no positions returned) or out of stock rejects the order with 422
  `PRODUCTS_UNAVAILABLE`. A failed warehouse lookup, including a 404, returns 502/504 and takes precedence over 422.
- A request must finish within about 1 s. The exact solver runs only within `CONSTANTS.OPTIMIZER_EXACT_WORK_BUDGET`,
  the heuristic otherwise. Measure timings and route lengths after any change in `src/modules/picking/optimizer/`.
- Warehouse calls are limited to `CONSTANTS.WAREHOUSE_CONCURRENCY` at once and retried on network errors, 5xx and
  429. Errors are never cached.
- Every optimizer change gets a case in `tests/optimizer.test.ts`, every validation rule one in
  `tests/validation.test.ts` (see the Tests table in CONTRIBUTING).
- No comments in code, except doc comments in `src/modules/picking/optimizer/` (see CONTRIBUTING).
- Fixed values go into the flat `CONSTANTS` object in `src/shared/constants.ts`, with an area prefix such as
  `HTTP_STATUS_` or `WAREHOUSE_`. Texts go into `src/shared/messages.ts`.
- Only values that differ per deployment are env vars: `src/config/env.ts`, `.env.example` with a one-line comment
  and the README table. Docker passes `.env` to the API with `env_file`.
- Validate every external input with zod and infer types from the schemas.
- Keep the repo lean: no new dependencies, services or files unless asked.
- Update `README.md` and `docs/` when behaviour, configuration or structure changes.
