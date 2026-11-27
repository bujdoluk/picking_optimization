import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { ERROR_CODES, HTTP_STATUS } from '../constants.js';
import { AppError, type ErrorResponse } from '../errors.js';
import { API_MESSAGES, LOG_MESSAGES } from '../messages.js';

interface ClientHttpError {
  status: number;
  message?: unknown;
  expose?: unknown;
  type?: unknown;
}

interface ErrorResult {
  status: number;
  body: ErrorResponse['error'];
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND, API_MESSAGES.routeNotFound(req.method, req.path)));
};

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const { status, body } = toErrorResult(err);
  if (status >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    req.log.error({ err }, LOG_MESSAGES.unhandledError);
  }

  const requestId = typeof req.id === 'object' ? undefined : String(req.id);
  const response: ErrorResponse = { error: { ...body, requestId } };
  res.status(status).json(response);
};

function toErrorResult(err: unknown): ErrorResult {
  if (err instanceof AppError) {
    return { status: err.statusCode, body: { code: err.code, message: err.message, details: err.details } };
  }

  if (err instanceof ZodError) {
    return {
      status: HTTP_STATUS.BAD_REQUEST,
      body: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: API_MESSAGES.validationFailed,
        details: z.treeifyError(err),
      },
    };
  }

  if (isClientHttpError(err)) {
    return {
      status: err.status,
      body: {
        code: err.type === 'entity.parse.failed' ? ERROR_CODES.INVALID_JSON : ERROR_CODES.BAD_REQUEST,
        message: err.expose !== false && typeof err.message === 'string' ? err.message : API_MESSAGES.badRequest,
      },
    };
  }

  return {
    status: HTTP_STATUS.INTERNAL_SERVER_ERROR,
    body: { code: ERROR_CODES.INTERNAL_SERVER_ERROR, message: API_MESSAGES.internalServerError },
  };
}

function isClientHttpError(err: unknown): err is ClientHttpError {
  if (typeof err !== 'object' || err === null || !('status' in err) || typeof err.status !== 'number') return false;
  return err.status >= HTTP_STATUS.BAD_REQUEST && err.status < HTTP_STATUS.INTERNAL_SERVER_ERROR;
}
