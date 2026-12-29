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
export const McpTransportSchema = z
  .enum(['stdio', 'http', 'sse', 'streamable-http'])
  .transform((value) => (value === 'stdio' ? 'stdio' : 'streamable-http'))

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
    manifest: z.unknown().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const CreateMcpServerSchema = z.object({
  name: z.string().trim().min(1).max(128),
  transport: McpTransportSchema,
  config: ConfigSchema.optional(),
  enabled: z.boolean().optional(),
})

export const McpSecretsInputSchema = z.object({
  env: z.record(z.string(), z.string()).optional(),
  headers: z.record(z.string(), z.string()).optional(),
})

export const UpdateMcpServerSchema = z
  .object({
    name: z.string().trim().min(1).max(128).optional(),
    transport: McpTransportSchema.optional(),
    config: ConfigSchema.nullable().optional(),
    enabled: z.boolean().optional(),
    serverName: z.string().trim().min(1).max(32).optional(),
    description: z.string().trim().max(500).optional(),
    version: z.string().trim().max(64).optional(),
    manifest: z.unknown().optional(),
    secrets: McpSecretsInputSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })

export const SkillImportSourceSchema = z.union([
  z.object({
    kind: z.literal('inline'),
    content: z.string().optional(),
    manifest: z.unknown().optional(),
  }),
  z.object({
    kind: z.literal('url'),
    url: z.string().trim().min(1).max(2048),
  }),
])

export const ImportSkillSchema = z.object({
  source: SkillImportSourceSchema,
  enabled: z.boolean().optional(),
})

export const McpImportSourceSchema = z.union([
  z.object({
    kind: z.literal('inline'),
    manifest: z.unknown(),
  }),
  z.object({
    kind: z.literal('url'),
    url: z.string().trim().min(1).max(2048),
  }),
])

export const ImportMcpServerSchema = z.object({
  source: McpImportSourceSchema,
  enabled: z.boolean().optional(),
})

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
export const MarketSkillSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
  limit: z.coerce.number().int().min(1).max(50).optional(),
})

export const MarketMcpSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(30).optional(),
})

export const MarketSkillImportSchema = z.object({
  id: z.string().trim().min(3).max(300),
  enabled: z.boolean().optional(),
})
