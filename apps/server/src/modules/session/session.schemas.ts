import { z } from 'zod'

export const SessionStatusSchema = z.enum(['active', 'archived'])

export const CreateSessionSchema = z.object({
  title: z.string().trim().min(1).max(255),
  providerKind: z.enum(['openai', 'anthropic', 'deepseek', 'custom']).optional(),
  model: z.string().trim().max(128).optional(),
})

export const UpdateSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    status: SessionStatusSchema.optional(),
  })
  .refine((value) => value.title !== undefined || value.status !== undefined, {
    message: 'At least one field is required',
  })

export const AppendEventSchema = z.object({
  type: z.string().trim().min(1).max(64),
  payload: z.record(z.string(), z.unknown()),
})

export const ListSessionsQuerySchema = z.object({
  status: SessionStatusSchema.optional(),
})
