# Extending the service

Where to make the most likely changes. After any change run `npm run lint`, `npm run typecheck` and `npm test`; after
an optimizer change also run `npm run bench`.

| Change | Where |
| --- | --- |
| Different distance model (aisles, stairs, elevators) | Write the function in `optimizer/geometry.ts` and use it in `buildGraph` (`optimizer/graph.ts`). The solvers only read precomputed distances, so they do not change. |
| Route ends somewhere (return to start, packing station) | Add the end point to the request schema, store a distance to it per position in `graph.ts`, and return it from `distanceBetween` when `to === NO_POSITION`. |
| Optimizer limits and effort | `CONSTANTS` in `src/shared/constants.ts`: `OPTIMIZER_EXACT_WORK_BUDGET` and `OPTIMIZER_MAX_EXACT_PRODUCTS` (when the exact solver is used), `OPTIMIZER_HEURISTIC_STARTS` (heuristic quality vs. time). |
| Another source of product positions | Implement `WarehouseClient` (`src/modules/warehouse/warehouse.types.ts`) and wire it in `src/container.ts`. |
| Another cache | Implement `PositionsCache` (`src/modules/warehouse/positions-cache.ts`) and choose it in `src/container.ts`. |
| New configuration value | `envSchema` in `src/config/env.ts`, `.env.example`, the README table and, if Docker needs it, `docker-compose.yml`. |
| New endpoint | A module in `src/modules/<feature>/` with schemas, service and router; add the path as a `ROUTE_*` key in `CONSTANTS` and mount the router in `src/app.ts`. |
| New error | Code as an `ERROR_CODE_*` key in `CONSTANTS` (`src/shared/constants.ts`), text in `API_MESSAGES` (`src/shared/messages.ts`), throw `AppError`, document it with `errorResponse(...)`. |
| More or fewer API instances | `API_REPLICAS` in `.env`, then `docker compose up -d`. |
| Rate limits | `RATE_LIMIT_PER_MINUTE` and `RATE_LIMIT_BURST` in `.env` (applied by Nginx). |
