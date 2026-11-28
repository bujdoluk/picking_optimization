# Extending the service

Where to make the most likely changes. After any change run `npm run lint`, `npm run typecheck` and `npm test`.

| Change | Where |
| --- | --- |
| Different distance model (aisles, stairs, elevators) | Change `calculateDistance` in `optimizer/geometry.ts`. The `WarehouseGraph` constructor (`optimizer/graph.ts`) precomputes all distances with it, and the solvers only read them, so they do not change. |
| Route ends somewhere (return to start, packing station) | Add the end point to the request schema, store a distance to it per candidate in `WarehouseGraph` (`graph.ts`), and return it from `distance` when `to === NO_CANDIDATE`. |
| Optimizer limits and effort | `CONSTANTS` in `src/shared/constants.ts`: `OPTIMIZER_EXACT_WORK_BUDGET` and `OPTIMIZER_MAX_EXACT_PRODUCTS` (when the exact solver is used), `OPTIMIZER_HEURISTIC_STARTS` (heuristic quality vs. time). |
| Another source of product positions | Implement `WarehouseClient` (`src/modules/warehouse/warehouse.types.ts`) and wire it in `src/container.ts`. |
| New configuration value | `envSchema` in `src/config/env.ts`, `.env.example` and the README table. Docker passes `.env` to the API automatically (`env_file`). |
| New endpoint | A module in `src/modules/<feature>/` with schemas, service and router; add the path as a `ROUTE_*` key in `CONSTANTS` and mount the router in `src/app.ts`. |
| New error | Code as an `ERROR_CODE_*` key in `CONSTANTS` (`src/shared/constants.ts`), text in `API_MESSAGES` (`src/shared/messages.ts`), throw `AppError`, document it with `errorResponse(...)`. |
| Request body size limit | `CONSTANTS.BODY_LIMIT` in `src/shared/constants.ts` and `client_max_body_size` in `deploy/nginx/templates/default.conf.template`. Keep both equal, about 10× the largest valid order (`MAX_PRODUCTS_PER_ORDER` × `MAX_PRODUCT_ID_LENGTH`). |
| Warehouse call limits | `CONSTANTS` in `src/shared/constants.ts`: `WAREHOUSE_CONCURRENCY` (calls in flight), `WAREHOUSE_TIMEOUT_MS`, `WAREHOUSE_MAX_RETRIES` and the `WAREHOUSE_RETRY_*` delays. `tests/picking.test.ts` checks the limit and the 429 retry. |
| New validation rule | `OptimizePickingRequestSchema` in `src/modules/picking/picking.schemas.ts`, plus a rejected and an accepted case in `tests/validation.test.ts`. |
| Proxy keep-alive | Nginx reuses connections to the API (`keepalive` in `deploy/nginx/templates/default.conf.template`, idle up to 60 s). `CONSTANTS.SERVER_KEEP_ALIVE_TIMEOUT_MS` must stay longer than that, so Node never closes a connection Nginx is about to reuse. |
| Rate limits | `RATE_LIMIT_PER_MINUTE` and `RATE_LIMIT_BURST` in `.env` (applied by Nginx). |
