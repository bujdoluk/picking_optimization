export const API_MESSAGES = Object.freeze({
  routeNotFound: (method: string, path: string) => `Route ${method} ${path} not found`,
  internalServerError: 'Internal server error',
  validationFailed: 'Request validation failed',
  badRequest: 'Bad request',
  warehouseTimeout: 'The warehouse API did not respond in time',
  warehouseUnavailable: 'The warehouse API is unavailable',
  productsUnavailable: (problems: readonly string[]) =>
    `Some products cannot be picked: ${problems.join('; ')}`,
  productNotFound: (productId: string) => `${productId}: not found`,
  productOutOfStock: (productId: string) => `${productId}: out of stock`,
  duplicateProductIds: (productIds: readonly string[]) =>
    `Duplicate product IDs: ${productIds.join(', ')}. Each product may be ordered once.`,
} as const);

export const ERROR_MESSAGES = Object.freeze({
  invalidEnvironment: (details: string) => `Invalid environment configuration:\n${details}`,
  invalidTrustProxy: 'Expected "true", "false" or a non-negative integer',
  warehouseApiKeyRequired: 'WAREHOUSE_API_KEY is required',
  invalidConcurrencyLimit: (limit: number) => `Concurrency limit must be a positive integer, got ${String(limit)}`,
  noCandidateLocations: (productId: string) => `Product ${productId} has no candidate locations`,
  warehouseTimedOut: (timeoutMs: number) => `Warehouse API timed out after ${String(timeoutMs)} ms`,
  warehouseUnreachable: 'Warehouse API is unreachable',
  warehouseHttpError: (status: number) => `Warehouse API responded with HTTP ${String(status)}`,
  warehouseInvalidJson: 'Warehouse API returned invalid JSON',
  warehouseUnexpectedPayload: 'Warehouse API returned an unexpected payload',
} as const);

export const LOG_MESSAGES = Object.freeze({
  serverError: 'HTTP server error',
  serverListening: 'Server listening',
  runningWithoutProxy: 'Running in production without a reverse proxy (TRUST_PROXY=false): no rate limiting is applied',
  shuttingDown: 'Shutting down gracefully',
  shutdownTimedOut: 'Graceful shutdown timed out, forcing exit',
  serverCloseFailed: 'Error while closing server',
  serverClosed: 'Server closed',
  resourceReleaseFailed: 'Error while releasing resources',
  unhandledRejection: 'Unhandled promise rejection',
  uncaughtException: 'Uncaught exception',
  unhandledError: 'Unhandled error',
  cacheDisabled: 'Warehouse positions cache disabled',
  cacheRedis: 'Warehouse positions cache: Redis',
  cacheInMemory: 'Warehouse positions cache: in-memory',
  redisUnavailable: 'Redis unavailable, falling back to the warehouse API',
  redisRestored: 'Redis connection restored',
  redisReadFailed: 'Redis cache read failed',
  redisWriteFailed: 'Redis cache write failed',
  routeOptimized: 'Picking route optimized',
  warehouseLookupFailed: 'Warehouse lookup failed',
  warehouseLookupRetrying: 'Retrying warehouse lookup',
} as const);
