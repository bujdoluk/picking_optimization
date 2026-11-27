import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import { HTTP_STATUS, REQUEST_ID, ROUTES } from '../constants.js';

export function createRequestLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req, res) => {
      const incoming = req.headers[REQUEST_ID.HEADER];
      const id = typeof incoming === 'string' && REQUEST_ID.PATTERN.test(incoming) ? incoming : randomUUID();
      res.setHeader(REQUEST_ID.HEADER, id);
      return id;
    },
    customLogLevel: (_req, res, err) => {
      if (err !== undefined || res.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) return 'error';
      if (res.statusCode >= HTTP_STATUS.BAD_REQUEST) return 'warn';
      return 'info';
    },
    serializers: {
      req: (req: { id: unknown; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url === ROUTES.HEALTH },
  });
}
