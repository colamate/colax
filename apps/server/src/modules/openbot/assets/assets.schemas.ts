/**
 * Copyright (c) 2026 Colax. All rights reserved.
 * Author: AI
 * Design By: dbxiao
 * Write By: AI
 */

import { z } from 'zod'

export const SkillSourceSchema = z.enum(['builtin', 'local', 'registry'])
export const McpTransportSchema = z.enum(['stdio', 'http', 'sse'])

const ConfigSchema = z.record(z.string(), z.unknown())

export const CreateSkillSchema = z.object({
  name: z.string().trim().min(1).max(128),
  source: SkillSourceSchema.optional(),
  config: ConfigSchema.optional(),
  enabled: z.boolean().optional(),
})

export const UpdateSkillSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    source: SkillSourceSchema.optional(),
    config: ConfigSchema.nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const CreateMcpServerSchema = z.object({
  name: z.string().trim().min(1).max(128),
  transport: McpTransportSchema,
  config: ConfigSchema.optional(),
  enabled: z.boolean().optional(),
})

export const UpdateMcpServerSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    transport: McpTransportSchema.optional(),
    config: ConfigSchema.nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const CreateAgentSchema = z.object({
  name: z.string().trim().min(1).max(128),
  description: z.string().trim().max(255).optional(),
  config: ConfigSchema.optional(),
  enabled: z.boolean().optional(),
})

export const UpdateAgentSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    description: z.string().trim().max(255).nullable().optional(),
    config: ConfigSchema.nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
