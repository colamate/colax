/**
 * @name app-error.ts
 * @description Error carrying an HTTP status and a stable machine-readable code.
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import { ZodError } from 'zod'

export type AppErrorDetails = Record<string, unknown> | undefined

/** Error carrying an HTTP status and a stable machine-readable code. */
export class AppError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details: AppErrorDetails

  constructor(statusCode: number, code: string, message: string, details?: AppErrorDetails) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST', details?: AppErrorDetails) =>
  new AppError(400, code, message, details)

export const unauthorized = (message = 'Authentication required', code = 'UNAUTHORIZED') =>
  new AppError(401, code, message)

export const forbidden = (message = 'Insufficient permissions', code = 'FORBIDDEN') =>
  new AppError(403, code, message)

export const notFound = (message = 'Not found', code = 'NOT_FOUND') =>
  new AppError(404, code, message)

export const conflict = (message: string, code = 'CONFLICT') => new AppError(409, code, message)

export const tooManyRequests = (message = 'Too many requests', code = 'RATE_LIMITED') =>
  new AppError(429, code, message)

export function isZodError(error: unknown): error is ZodError {
  return error instanceof ZodError
}
