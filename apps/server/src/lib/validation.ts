import type { ZodType } from 'zod'

import { badRequest } from './app-error.js'

/** Parse untrusted input, converting zod failures into a 400 AppError. */
export function parseInput<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)

  if (!result.success) {
    throw badRequest('Invalid request payload', 'VALIDATION_ERROR', {
      issues: result.error.issues,
    })
  }

  return result.data
}
