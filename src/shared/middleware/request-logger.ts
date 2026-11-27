import { randomUUID } from 'node:crypto';
import { pinoHttp, type HttpLogger } from 'pino-http';
import type { Logger } from 'pino';
import { CONSTANTS } from '../constants.js';

export function createRequestLogger(logger: Logger): HttpLogger {
  return pinoHttp({
    logger,
    genReqId: (req, res) => {
      const incoming = req.headers[CONSTANTS.REQUEST_ID_HEADER];
      const id = typeof incoming === 'string' && CONSTANTS.REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
      res.setHeader(CONSTANTS.REQUEST_ID_HEADER, id);
      return id;
    },
    customLogLevel: (_req, res, err) => {
      if (err !== undefined || res.statusCode >= CONSTANTS.HTTP_STATUS_INTERNAL_SERVER_ERROR) return 'error';
      if (res.statusCode >= CONSTANTS.HTTP_STATUS_BAD_REQUEST) return 'warn';
      return 'info';
    },
    serializers: {
      req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url === CONSTANTS.ROUTE_HEALTH },
  });
}
