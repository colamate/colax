/**
 * @name assets.schemas.ts
 * @description Server servers/widgets/openbot/assets/assets.schemas.ts 的数据结构校验定义
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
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
