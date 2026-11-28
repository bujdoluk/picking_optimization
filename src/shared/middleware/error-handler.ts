import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { CONSTANTS, type ErrorCode } from '../constants.js';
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
  next(new AppError(
    CONSTANTS.HTTP_STATUS_NOT_FOUND,
    CONSTANTS.ERROR_CODE_NOT_FOUND,
    API_MESSAGES.routeNotFound(req.method, req.path),
  ));
};

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const { status, body } = toErrorResult(err);
  if (status >= CONSTANTS.HTTP_STATUS_INTERNAL_SERVER_ERROR) {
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
      status: CONSTANTS.HTTP_STATUS_BAD_REQUEST,
      body: {
        code: CONSTANTS.ERROR_CODE_VALIDATION_ERROR,
        message: API_MESSAGES.validationFailed,
        details: z.treeifyError(err),
      },
    };
  }

  if (isClientHttpError(err)) {
    return {
      status: err.status,
      body: {
        code: toClientErrorCode(err.type),
        message: err.expose !== false && typeof err.message === 'string' ? err.message : API_MESSAGES.badRequest,
      },
    };
  }

  return {
    status: CONSTANTS.HTTP_STATUS_INTERNAL_SERVER_ERROR,
    body: { code: CONSTANTS.ERROR_CODE_INTERNAL_SERVER_ERROR, message: API_MESSAGES.internalServerError },
  };
}

function toClientErrorCode(type: unknown): ErrorCode {
  if (type === 'entity.parse.failed') return CONSTANTS.ERROR_CODE_INVALID_JSON;
  if (type === 'entity.too.large') return CONSTANTS.ERROR_CODE_PAYLOAD_TOO_LARGE;
  return CONSTANTS.ERROR_CODE_BAD_REQUEST;
}

function isClientHttpError(err: unknown): err is ClientHttpError {
  if (typeof err !== 'object' || err === null || !('status' in err) || typeof err.status !== 'number') return false;
  return err.status >= CONSTANTS.HTTP_STATUS_BAD_REQUEST && err.status < CONSTANTS.HTTP_STATUS_INTERNAL_SERVER_ERROR;
}
