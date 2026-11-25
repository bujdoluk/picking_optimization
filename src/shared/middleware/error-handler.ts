import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { AppError, type ErrorResponse } from '../errors.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`));
};

/** Errors thrown by Express/body-parser (http-errors) carry a 4xx `status` and an `expose` flag. */
function isHttpError(err: unknown): err is { status: number; message: string; expose?: boolean; type?: string } {
  return typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number';
}

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  let status = 500;
  let body: ErrorResponse['error'] = { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' };

  if (err instanceof AppError) {
    status = err.statusCode;
    body = { code: err.code, message: err.message, details: err.details };
  } else if (err instanceof ZodError) {
    status = 400;
    body = { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: z.treeifyError(err) };
  } else if (isHttpError(err) && err.status >= 400 && err.status < 500) {
    status = err.status;
    body = {
      code: err.type === 'entity.parse.failed' ? 'INVALID_JSON' : 'BAD_REQUEST',
      message: err.expose === false ? 'Bad request' : err.message,
    };
  }

  // 4xx responses are already logged by the access logger; only unexpected errors need the stack.
  if (status >= 500) {
    req.log.error({ err }, 'Unhandled error');
  }

  const response: ErrorResponse = { error: { ...body, requestId: typeof req.id === 'object' ? undefined : String(req.id) } };
  res.status(status).json(response);
};
