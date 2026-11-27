import type { Logger } from 'pino';
import { sleep } from '../../shared/concurrency.js';
import { HTTP_STATUS, WAREHOUSE_CLIENT } from '../../shared/constants.js';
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
  timeoutMs: number;
  maxRetries: number;
  logger: Logger;
}

export class HttpWarehouseClient implements WarehouseClient {
  private readonly baseUrl: string;
  private readonly options: HttpWarehouseClientOptions;

  constructor(options: HttpWarehouseClientOptions) {
    this.options = options;
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async getProductPositions(productId: string): Promise<readonly ProductPosition[]> {
    for (let attempt = 0; attempt < this.options.maxRetries; attempt++) {
      try {
        return await this.fetchPositions(productId);
      } catch (err) {
        if (!isRetryable(err)) throw err;
        await this.waitBeforeRetry(productId, attempt, err);
      }
    }
    return this.fetchPositions(productId);
  }

  private async fetchPositions(productId: string): Promise<readonly ProductPosition[]> {
    const response = await this.send(productId);
    if (response.status === HTTP_STATUS.NOT_FOUND) return [];
    if (!response.ok) {
      throw new WarehouseLookupError('http', ERROR_MESSAGES.warehouseHttpError(response.status), {
        status: response.status,
      });
    }
    return parsePositions(response);
  }

  private async send(productId: string): Promise<Response> {
    const url = `${this.baseUrl}/products/${encodeURIComponent(productId)}/positions`;
    try {
      return await fetch(url, {
        headers: { 'x-api-key': this.options.apiKey, 'accept': 'application/json' },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        throw new WarehouseLookupError('timeout', ERROR_MESSAGES.warehouseTimedOut(this.options.timeoutMs), { cause: err });
      }
      throw new WarehouseLookupError('network', ERROR_MESSAGES.warehouseUnreachable, { cause: err });
    }
  }

  private async waitBeforeRetry(productId: string, attempt: number, err: WarehouseLookupError): Promise<void> {
    const delay = backoffDelay(attempt);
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

function isRetryable(err: unknown): err is WarehouseLookupError {
  return err instanceof WarehouseLookupError && err.retryable;
}

function backoffDelay(attempt: number): number {
  const baseDelay = WAREHOUSE_CLIENT.RETRY_BASE_DELAY_MS;
  return baseDelay * WAREHOUSE_CLIENT.RETRY_BACKOFF_FACTOR ** attempt + Math.random() * baseDelay;
}
