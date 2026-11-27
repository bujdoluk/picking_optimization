import { z } from 'zod';
import { ERROR_CODES, type ErrorCode, type HttpStatus } from './constants.js';

export class AppError extends Error {
  readonly statusCode: HttpStatus;
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(statusCode: HttpStatus, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const ErrorResponseSchema = z
  .object({
    error: z.object({
      code: z.enum(ERROR_CODES),
      message: z.string(),
      requestId: z.string().optional(),
      details: z.unknown().optional(),
    }),
  })
  .meta({ id: 'ErrorResponse' });

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
