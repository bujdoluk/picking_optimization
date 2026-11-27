import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from 'pino';
import { createLimiter } from '../../shared/concurrency.js';
import { CONSTANTS } from '../../shared/constants.js';
import { ERROR_MESSAGES, LOG_MESSAGES } from '../../shared/messages.js';
import {
  ProductPositionsSchema,
  WarehouseLookupError,
  type ProductPosition,
  type WarehouseClient,
} from './warehouse.types.js';

export interface HttpWarehouseClientOptions {
  baseUrl: string;
  apiKey: string;
  logger: Logger;
}

export class HttpWarehouseClient implements WarehouseClient {
  private readonly baseUrl: string;
  private readonly options: HttpWarehouseClientOptions;
  private readonly limit = createLimiter(CONSTANTS.WAREHOUSE_CONCURRENCY);

  constructor(options: HttpWarehouseClientOptions) {
    this.options = options;
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async getProductPositions(productId: string): Promise<readonly ProductPosition[]> {
    for (let attempt = 0; attempt < CONSTANTS.WAREHOUSE_MAX_RETRIES; attempt++) {
      try {
        return await this.fetchPositionsWhenFree(productId);
      } catch (err) {
        if (!isRetryable(err)) throw err;
        await this.waitBeforeRetry(productId, attempt, err);
      }
    }
    return this.fetchPositionsWhenFree(productId);
  }

  private fetchPositionsWhenFree(productId: string): Promise<readonly ProductPosition[]> {
    return this.limit(() => this.fetchPositions(productId));
  }

  private async fetchPositions(productId: string): Promise<readonly ProductPosition[]> {
    const response = await this.send(productId);
    if (response.status === CONSTANTS.HTTP_STATUS_NOT_FOUND) return [];
    if (!response.ok) {
      throw new WarehouseLookupError('http', ERROR_MESSAGES.warehouseHttpError(response.status), {
        status: response.status,
        retryAfterMs: parseRetryAfter(response.headers.get('retry-after')),
      });
    }
    return parsePositions(response);
  }

  private async send(productId: string): Promise<Response> {
    const url = `${this.baseUrl}/products/${encodeURIComponent(productId)}/positions`;
    try {
      return await fetch(url, {
        headers: { 'x-api-key': this.options.apiKey, 'accept': 'application/json' },
        signal: AbortSignal.timeout(CONSTANTS.WAREHOUSE_TIMEOUT_MS),
      });
    } catch (err) {
      if (isTimeout(err)) throw timeoutError(err);
      throw new WarehouseLookupError('network', ERROR_MESSAGES.warehouseUnreachable, { cause: err });
    }
  }

  private async waitBeforeRetry(productId: string, attempt: number, err: WarehouseLookupError): Promise<void> {
    const delay = Math.min(err.retryAfterMs ?? backoffDelay(attempt), CONSTANTS.WAREHOUSE_RETRY_MAX_DELAY_MS);
    this.options.logger.warn(
      { productId, attempt: attempt + 1, delayMs: Math.round(delay), err: err.message },
      LOG_MESSAGES.warehouseLookupRetrying,
    );
    await sleep(delay);
  }
}

async function parsePositions(response: Response): Promise<readonly ProductPosition[]> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (err) {
    if (isTimeout(err)) throw timeoutError(err);
    throw new WarehouseLookupError('invalid_response', ERROR_MESSAGES.warehouseInvalidJson, { cause: err });
  }

  const parsed = ProductPositionsSchema.safeParse(payload);
  if (!parsed.success) {
    throw new WarehouseLookupError('invalid_response', ERROR_MESSAGES.warehouseUnexpectedPayload, {
      cause: parsed.error,
    });
  }
  return parsed.data;
}

function isTimeout(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'TimeoutError';
}

function timeoutError(cause: unknown): WarehouseLookupError {
  return new WarehouseLookupError('timeout', ERROR_MESSAGES.warehouseTimedOut(CONSTANTS.WAREHOUSE_TIMEOUT_MS), { cause });
}

function isRetryable(err: unknown): err is WarehouseLookupError {
  return err instanceof WarehouseLookupError && err.retryable;
}

function parseRetryAfter(header: string | null): number | undefined {
  if (header === null || header.trim() === '') return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * CONSTANTS.WAREHOUSE_MS_PER_SECOND);
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

function backoffDelay(attempt: number): number {
  const baseDelay = CONSTANTS.WAREHOUSE_RETRY_BASE_DELAY_MS;
  return baseDelay * CONSTANTS.WAREHOUSE_RETRY_BACKOFF_FACTOR ** attempt + Math.random() * baseDelay;
}
