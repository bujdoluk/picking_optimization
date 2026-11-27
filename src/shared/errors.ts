import { z } from 'zod';
import { CONSTANTS, type ErrorCode, type HttpStatus } from './constants.js';

const ERROR_CODE_VALUES = Object.entries(CONSTANTS)
  .filter(([key]) => key.startsWith('ERROR_CODE_'))
  .map(([, value]) => value) as ErrorCode[];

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
      code: z.enum(ERROR_CODE_VALUES),
      message: z.string(),
      requestId: z.string().optional(),
      details: z.unknown().optional(),
    }),
  })
  .meta({ id: 'ErrorResponse' });

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
