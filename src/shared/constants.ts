export const ROUTES = Object.freeze({
  HEALTH: '/health',
  PICKING_OPTIMIZE: '/picking/optimize',
  OPENAPI_JSON: '/openapi.json',
  DOCS: '/docs',
} as const);

export const HTTP_STATUS = Object.freeze({
  OK: 200,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  UNPROCESSABLE_CONTENT: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
} as const);

export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

export const ERROR_CODES = Object.freeze({
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_JSON: 'INVALID_JSON',
  BAD_REQUEST: 'BAD_REQUEST',
  PRODUCTS_UNAVAILABLE: 'PRODUCTS_UNAVAILABLE',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  WAREHOUSE_TIMEOUT: 'WAREHOUSE_TIMEOUT',
  WAREHOUSE_UNAVAILABLE: 'WAREHOUSE_UNAVAILABLE',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const);

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const HTTP_SERVER = Object.freeze({
  // ~10x the largest valid order (MAX_PRODUCTS_PER_ORDER x MAX_PRODUCT_ID_LENGTH).
  // Keep in sync with client_max_body_size in deploy/nginx/templates/default.conf.template.
  BODY_LIMIT: '100kb',
} as const);

export const REQUEST_ID = Object.freeze({
  HEADER: 'x-request-id',
  PATTERN: /^[\w-]{1,128}$/,
} as const);

export const PICKING = Object.freeze({
  MAX_PRODUCT_ID_LENGTH: 100,
} as const);

export const WAREHOUSE_CLIENT = Object.freeze({
  RETRY_BASE_DELAY_MS: 200,
  RETRY_BACKOFF_FACTOR: 2,
} as const);

export const REDIS_CACHE = Object.freeze({
  KEY_PREFIX: 'picking:positions:v1:',
  CONNECT_TIMEOUT_MS: 2_000,
  MAX_RETRIES_PER_REQUEST: 1,
} as const);

export const ROUTE_OPTIMIZER = Object.freeze({
  EXACT_WORK_BUDGET: 1e8,
  MAX_IMPROVEMENT_PASSES: 100,
  HEURISTIC_STARTS: 32,
  MAX_OR_OPT_SEGMENT: 3,
  MAX_EXACT_PRODUCTS: 20,
  EPSILON: 1e-9,
  NO_POSITION: -1,
} as const);
